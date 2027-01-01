(() => {
  'use strict';

  // =========================================================================
  // Shared Palette & Global Animation Controller
  // =========================================================================
  const C = {
    bg: '#060a11',
    panel: '#0e1726',
    panel2: '#142238',
    border: 'rgba(148, 184, 232, 0.2)',
    text: '#eaf1fb',
    soft: '#9fb2cc',
    muted: '#6f84a3',
    cyan: '#38bdf8',
    cyanBright: '#00e5ff',
    emerald: '#34d399',
    amber: '#fbbf24',
    red: '#f87171',
    violet: '#a78bfa'
  };

  const state = {
    paused: false,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    time: 0,
    siliconMode: 'compare',
    prefillReuse: true,
    siliconSpeed: 1,
    frostType: 'frost3',
    signBit: 0,
    selectedSeg: 'scale',
    activeGroup: 0,
    asymMode: 'asym',
    fidSplit: 'main',
    fidMetric: 'flips',
    softmaxT: 0,
    vramProfile: 'frost35',
    archiveSimTime: 0,
    archiveSimRunning: true,
    specMode: 'pastree',
    trapTemp: 0,
    trapTopP: 1.0,
    trapTopK: 0,
    trapMinP: 0,
    concN: 16,
    curveMetric: 'wall',
    raceTime: 0,
    raceRunning: true,
    cpuMode: 'partitioned'
  };

  // Helper: HiDPI Canvas setup
  const canvasRegistry = [];
  function registerCanvas(id, drawFn) {
    const el = document.getElementById(id);
    if (!el) return null;
    const entry = {
      el,
      ctx: el.getContext('2d'),
      w: 300,
      h: 200,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      visible: true,
      draw: drawFn
    };
    function resize() {
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      entry.dpr = Math.min(window.devicePixelRatio || 1, 2);
      entry.w = rect.width;
      entry.h = rect.height;
      el.width = Math.round(rect.width * entry.dpr);
      el.height = Math.round(rect.height * entry.dpr);
      entry.ctx.setTransform(entry.dpr, 0, 0, entry.dpr, 0, 0);
      entry.draw(entry.ctx, entry.w, entry.h, state.time);
    }
    entry.resize = resize;
    canvasRegistry.push(entry);
    if ('ResizeObserver' in window) {
      new ResizeObserver(resize).observe(el);
    }
    resize();
    return entry;
  }

  // Drawing utilities
  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawBox(ctx, x, y, w, h, opts = {}) {
    roundRect(ctx, x, y, w, h, opts.r ?? 8);
    if (opts.fill) {
      ctx.fillStyle = opts.fill;
      ctx.fill();
    }
    if (opts.stroke) {
      ctx.strokeStyle = opts.stroke;
      ctx.lineWidth = opts.lw ?? 1.2;
      ctx.stroke();
    }
  }

  function drawText(ctx, txt, x, y, opts = {}) {
    ctx.font = opts.font || '600 11px Inter, sans-serif';
    ctx.fillStyle = opts.color || C.text;
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = opts.base || 'middle';
    ctx.fillText(txt, x, y);
  }

  function drawPacket(ctx, x, y, r, color) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // 0. HERO CANVAS: RTX 3090 sm_86 Vertical Architecture Flow
  // =========================================================================
  registerCanvas('heroCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 380;
    const pad = compact ? 10 : 16;

    // Subtle circuit trace background
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    for (let x = pad; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // 4 stacked architectural layers with animated data streams flowing upward
    const layers = [
      {
        label: '1 · GDDR6X 24 GB (936 GB/s)',
        sub: '10,240 Experts (FROST) + Q8_0 Dense + INT8 KV',
        color: C.cyan,
        fill: 'rgba(56, 189, 248, 0.11)'
      },
      {
        label: '2 · SM Shared Memory Decode',
        sub: '128-w Codebooks · ≤64 regs/thr · 0 Spills',
        color: C.emerald,
        fill: 'rgba(52, 211, 153, 0.11)'
      },
      {
        label: '3 · Native INT8 K32 Tensor Cores',
        sub: '82 Ampere SMs · 2× Prompt-Tile Reuse',
        color: C.amber,
        fill: 'rgba(251, 191, 36, 0.11)'
      },
      {
        label: '4 · DFlash-2 / PASTree-16 & Paged Batch',
        sub: '>220 tok/s (N=1) · 306.1 tok/s (N=16)',
        color: C.violet,
        fill: 'rgba(167, 139, 250, 0.12)'
      }
    ];

    const topPad = 14;
    const botPad = 14;
    const gap = compact ? 10 : 13;
    const boxH = (h - topPad - botPad - gap * 3) / 4;
    const boxW = w - pad * 2;

    // Draw vertical data buses behind boxes
    const busXs = [pad + boxW * 0.18, pad + boxW * 0.5, pad + boxW * 0.82];
    busXs.forEach((bx, bi) => {
      ctx.strokeStyle = 'rgba(148, 184, 232, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, h - botPad - boxH * 0.5);
      ctx.lineTo(bx, topPad + boxH * 0.5);
      ctx.stroke();

      // Animated rising packets
      for (let p = 0; p < 3; p++) {
        const prog = ((t * 0.42 + bi * 0.27 + p * 0.33) % 1);
        const py = (h - botPad - boxH * 0.5) - prog * (h - topPad - botPad - boxH);
        const col = prog < 0.33 ? C.cyan : prog < 0.66 ? C.emerald : C.violet;
        drawPacket(ctx, bx, py, compact ? 2.6 : 3.2, col);
      }
    });

    // Draw layers bottom-to-top so GDDR6X is foundation
    layers.forEach((layer, idx) => {
      const revIdx = 3 - idx;
      const y = topPad + revIdx * (boxH + gap);
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 - idx * 0.9);

      drawBox(ctx, pad, y, boxW, boxH, {
        fill: C.panel,
        stroke: layer.color,
        lw: 1.1 + pulse * 0.5,
        r: 10
      });

      // Left accent bar
      drawBox(ctx, pad, y, 5, boxH, { fill: layer.color, r: 3 });

      // Text
      drawText(ctx, layer.label, pad + 14, y + boxH * 0.36, {
        font: `700 ${compact ? 11 : 12.5}px JetBrains Mono, monospace`,
        color: layer.color
      });
      drawText(ctx, layer.sub, pad + 14, y + boxH * 0.72, {
        font: `500 ${compact ? 10 : 11.5}px Inter, sans-serif`,
        color: C.soft
      });

      // Animated right-side micro activity bars (representing SM lanes)
      if (w > 340) {
        const bars = 6;
        const bw = 4;
        const bgap = 3;
        const startX = pad + boxW - (bars * (bw + bgap)) - 10;
        for (let b = 0; b < bars; b++) {
          const bh = 6 + (boxH - 18) * (0.3 + 0.7 * Math.abs(Math.sin(t * 3.1 + idx * 1.3 + b * 0.8)));
          ctx.fillStyle = layer.color;
          ctx.globalAlpha = 0.65;
          roundRect(ctx, startX + b * (bw + bgap), y + boxH - 8 - bh, bw, bh, 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    });
  });

  // =========================================================================
  // 1. SILICON MISMATCH CANVAS (Traditional 4-bit GGUF vs Tundra FROST)
  // =========================================================================
  registerCanvas('siliconCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const speed = state.siliconSpeed;
    const tt = t * speed;
    const compact = w < 560;
    const mode = state.siliconMode;

    function drawLane(y0, laneH, isFrost) {
      const padX = compact ? 10 : 18;
      const innerW = w - padX * 2;
      const titleCol = isFrost ? C.cyanBright : C.red;

      // Lane backdrop
      drawBox(ctx, padX, y0, innerW, laneH, {
        fill: isFrost ? 'rgba(56, 189, 248, 0.04)' : 'rgba(248, 113, 113, 0.04)',
        stroke: isFrost ? 'rgba(56, 189, 248, 0.25)' : 'rgba(248, 113, 113, 0.24)',
        r: 11
      });

      // Lane title
      drawText(
        ctx,
        compact
          ? (isFrost ? 'TUNDRA FROST (sm_86) · Shared-Mem → K32' : 'TRADITIONAL GGUF · FP16 Register Detour')
          : (isFrost
            ? 'TUNDRA FROST (sm_86) — Shared-Mem Codebook → Native K32 INT8'
            : 'TRADITIONAL 4-BIT GGUF — Register FP16 Dequant Detour'),
        padX + 10,
        y0 + 16,
        {
          font: `700 ${compact ? 9.2 : 12}px JetBrains Mono, monospace`,
          color: titleCol
        }
      );

      // Compute stage boxes: 4 columns on desktop, clean 2×2 grid on narrow phones
      const topY = y0 + 30;
      const availH = laneH - 40;
      const boxes = [];
      if (compact) {
        const gX = 8, gY = 8;
        const bW = (innerW - 20 - gX) / 2;
        const bH = (availH - gY) / 2;
        boxes.push(
          { x: padX + 10, y: topY, w: bW, h: bH },
          { x: padX + 10 + bW + gX, y: topY, w: bW, h: bH },
          { x: padX + 10, y: topY + bH + gY, w: bW, h: bH },
          { x: padX + 10 + bW + gX, y: topY + bH + gY, w: bW, h: bH }
        );
        // Connectors for 2x2 flow: 0->1, 1->2, 2->3
        ctx.strokeStyle = isFrost ? 'rgba(56, 189, 248, 0.45)' : 'rgba(248, 113, 113, 0.45)';
        ctx.lineWidth = 1.8;
        // 0 -> 1
        ctx.beginPath();
        ctx.moveTo(boxes[0].x + bW, boxes[0].y + bH / 2);
        ctx.lineTo(boxes[1].x, boxes[1].y + bH / 2);
        ctx.stroke();
        // 2 -> 3
        ctx.beginPath();
        ctx.moveTo(boxes[2].x + bW, boxes[2].y + bH / 2);
        ctx.lineTo(boxes[3].x, boxes[3].y + bH / 2);
        ctx.stroke();
        const prog = (tt * (isFrost ? 1.05 : 0.55)) % 1;
        drawPacket(ctx, boxes[0].x + bW + gX * prog, boxes[0].y + bH / 2, 2.6, isFrost ? C.cyanBright : C.amber);
        drawPacket(ctx, boxes[2].x + bW + gX * ((prog + 0.5) % 1), boxes[2].y + bH / 2, 2.6, isFrost ? C.cyanBright : C.amber);
      } else {
        const gap = 16;
        const sW = (innerW - 24 - gap * 3) / 4;
        for (let i = 0; i < 4; i++) {
          boxes.push({ x: padX + 12 + i * (sW + gap), y: topY, w: sW, h: availH });
        }
        for (let i = 0; i < 3; i++) {
          const x1 = boxes[i].x + boxes[i].w;
          const x2 = boxes[i + 1].x;
          const cy = topY + availH * 0.5;
          ctx.strokeStyle = isFrost ? 'rgba(56, 189, 248, 0.45)' : 'rgba(248, 113, 113, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x1, cy);
          ctx.lineTo(x2, cy);
          ctx.stroke();
          const prog = (tt * (isFrost ? 1.05 : 0.55) + i * 0.25) % 1;
          drawPacket(ctx, x1 + (x2 - x1) * prog, cy, 3.2, isFrost ? C.cyanBright : C.amber);
        }
      }

      // Stage 0: GDDR6X
      const b0 = boxes[0];
      drawBox(ctx, b0.x, b0.y, b0.w, b0.h, { fill: C.panel, stroke: C.border, r: 8 });
      drawText(ctx, 'GDDR6X', b0.x + b0.w / 2, b0.y + b0.h * 0.26, {
        font: `700 ${compact ? 10 : 11.5}px JetBrains Mono, monospace`,
        color: C.cyan,
        align: 'center'
      });
      drawText(ctx, '936 GB/s', b0.x + b0.w / 2, b0.y + b0.h * 0.52, {
        font: `500 ${compact ? 9.5 : 10.5}px JetBrains Mono, monospace`,
        color: C.soft,
        align: 'center'
      });
      drawText(ctx, isFrost ? 'FROST blocks' : 'Packed 4-bit', b0.x + b0.w / 2, b0.y + b0.h * 0.80, {
        font: `500 ${compact ? 9 : 10}px Inter, sans-serif`,
        color: C.muted,
        align: 'center'
      });

      // Stage 1: Decode Location (Registers vs Shared Mem)
      const b1 = boxes[1];
      if (!isFrost) {
        drawBox(ctx, b1.x, b1.y, b1.w, b1.h, {
          fill: 'rgba(248, 113, 113, 0.1)',
          stroke: C.red,
          r: 8
        });
        drawText(ctx, 'FP16 UNPACK', b1.x + b1.w / 2, b1.y + 15, {
          font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
          color: C.red,
          align: 'center'
        });

        const barX = b1.x + 10;
        const barW = b1.w - 20;
        const barY = b1.y + (compact ? 26 : 34);
        const barH = compact ? 11 : 14;
        drawBox(ctx, barX, barY, barW, barH, { fill: 'rgba(0,0,0,0.45)', r: 4 });
        const fillPct = 0.84 + 0.11 * Math.sin(tt * 3.2);
        drawBox(ctx, barX, barY, barW * fillPct, barH, { fill: C.red, r: 4 });

        const limX = barX + barW * 0.68;
        ctx.strokeStyle = C.amber;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(limX, barY - 3);
        ctx.lineTo(limX, barY + barH + 3);
        ctx.stroke();

        drawText(ctx, '>64 regs/thr!', b1.x + b1.w / 2, barY + barH + 12, {
          font: `700 ${compact ? 8.8 : 10}px JetBrains Mono, monospace`,
          color: C.amber,
          align: 'center'
        });

        const dropProg = (tt * 1.1) % 1;
        drawPacket(ctx, b1.x + b1.w * 0.35, barY + barH + dropProg * (compact ? 18 : 26), 2.2, C.red);
        drawPacket(ctx, b1.x + b1.w * 0.65, barY + barH + ((dropProg + 0.5) % 1) * (compact ? 18 : 26), 2.2, C.red);
        drawText(ctx, 'Local-Mem Spill', b1.x + b1.w / 2, b1.y + b1.h - 11, {
          font: `600 ${compact ? 8.5 : 9.5}px JetBrains Mono, monospace`,
          color: C.red,
          align: 'center'
        });
      } else {
        drawBox(ctx, b1.x, b1.y, b1.w, b1.h, {
          fill: 'rgba(56, 189, 248, 0.1)',
          stroke: C.cyan,
          r: 8
        });
        drawText(ctx, 'SHARED MEM', b1.x + b1.w / 2, b1.y + 15, {
          font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
          color: C.cyanBright,
          align: 'center'
        });

        const barX = b1.x + 10;
        const barW = b1.w - 20;
        const barY = b1.y + (compact ? 26 : 34);
        const barH = compact ? 11 : 14;
        drawBox(ctx, barX, barY, barW, barH, { fill: 'rgba(0,0,0,0.45)', r: 4 });
        const fillPct = 0.60 + 0.03 * Math.sin(tt * 2.2);
        drawBox(ctx, barX, barY, barW * fillPct, barH, { fill: C.emerald, r: 4 });

        const limX = barX + barW * 0.68;
        ctx.strokeStyle = C.amber;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(limX, barY - 3);
        ctx.lineTo(limX, barY + barH + 3);
        ctx.stroke();

        drawText(ctx, '≤64 regs · 0 spill', b1.x + b1.w / 2, barY + barH + 12, {
          font: `700 ${compact ? 8.8 : 10}px JetBrains Mono, monospace`,
          color: C.emerald,
          align: 'center'
        });
        drawText(ctx, 'In-Place Codebook', b1.x + b1.w / 2, b1.y + b1.h - 11, {
          font: `500 ${compact ? 8.5 : 9.5}px Inter, sans-serif`,
          color: C.soft,
          align: 'center'
        });
      }

      // Stage 2: Warp Occupancy / Reuse
      const b2 = boxes[2];
      drawBox(ctx, b2.x, b2.y, b2.w, b2.h, {
        fill: C.panel,
        stroke: isFrost ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 191, 36, 0.35)',
        r: 8
      });
      drawText(ctx, isFrost ? 'WARP RESIDENCY' : 'WARP OCCUPANCY', b2.x + b2.w / 2, b2.y + 15, {
        font: `700 ${compact ? 8.8 : 10}px JetBrains Mono, monospace`,
        color: isFrost ? C.emerald : C.amber,
        align: 'center'
      });

      const cols = 4, rows = 2;
      const cellW = (b2.w - 20 - (cols - 1) * 4) / cols;
      const cellH = compact ? 11 : 14;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const active = isFrost ? true : idx < 4;
          const glow = active ? 0.65 + 0.35 * Math.sin(tt * 3 + idx * 0.7) : 0.15;
          ctx.fillStyle = isFrost
            ? `rgba(52, 211, 153, ${glow})`
            : active
              ? `rgba(251, 191, 36, ${glow})`
              : 'rgba(248, 113, 113, 0.15)';
          roundRect(ctx, b2.x + 10 + c * (cellW + 4), b2.y + (compact ? 25 : 30) + r * (cellH + 4), cellW, cellH, 3);
          ctx.fill();
        }
      }

      drawText(
        ctx,
        isFrost
          ? (state.prefillReuse ? '16-row tile: 2× reuse' : 'Full SM occupancy')
          : 'Drops active warps',
        b2.x + b2.w / 2,
        b2.y + b2.h - 11,
        {
          font: `600 ${compact ? 8.5 : 9.5}px JetBrains Mono, monospace`,
          color: isFrost ? C.cyan : C.red,
          align: 'center'
        }
      );

      if (isFrost && state.prefillReuse && !compact) {
        ctx.save();
        ctx.strokeStyle = C.cyanBright;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(b2.x + b2.w * 0.5, b2.y + b2.h * 0.54, Math.min(b2.w * 0.36, 26), 0.25 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      // Stage 3: Tensor Cores
      const b3 = boxes[3];
      drawBox(ctx, b3.x, b3.y, b3.w, b3.h, {
        fill: C.panel,
        stroke: isFrost ? C.cyanBright : C.border,
        r: 8
      });

      const subH = (b3.h - 18) / 2;
      const int8Active = isFrost;
      const int8Pulse = int8Active ? 0.55 + 0.45 * Math.sin(tt * 5.2) : 0;
      drawBox(ctx, b3.x + 7, b3.y + 6, b3.w - 14, subH, {
        fill: int8Active ? `rgba(0, 229, 255, ${0.14 + int8Pulse * 0.16})` : 'rgba(255,255,255,0.02)',
        stroke: int8Active ? C.cyanBright : 'rgba(148,184,232,0.14)',
        r: 6
      });
      drawText(ctx, 'INT8 K32 TC', b3.x + b3.w / 2, b3.y + 6 + subH * 0.36, {
        font: `700 ${compact ? 9 : 10.5}px JetBrains Mono, monospace`,
        color: int8Active ? C.cyanBright : C.muted,
        align: 'center'
      });
      drawText(ctx, int8Active ? 'ACTIVE · HIGH TPUT' : 'IDLE / UNUSED', b3.x + b3.w / 2, b3.y + 6 + subH * 0.74, {
        font: `600 ${compact ? 8 : 9}px JetBrains Mono, monospace`,
        color: int8Active ? C.emerald : C.muted,
        align: 'center'
      });

      const fp16Active = !isFrost;
      const fpPulse = fp16Active ? 0.45 + 0.35 * Math.sin(tt * 2.5) : 0;
      drawBox(ctx, b3.x + 7, b3.y + 12 + subH, b3.w - 14, subH, {
        fill: fp16Active ? `rgba(251, 191, 36, ${0.12 + fpPulse * 0.12})` : 'rgba(255,255,255,0.02)',
        stroke: fp16Active ? C.amber : 'rgba(148,184,232,0.12)',
        r: 6
      });
      drawText(ctx, 'FP16 Math', b3.x + b3.w / 2, b3.y + 12 + subH * 1.36, {
        font: `700 ${compact ? 9 : 10.5}px JetBrains Mono, monospace`,
        color: fp16Active ? C.amber : C.muted,
        align: 'center'
      });
      drawText(ctx, fp16Active ? 'Detour Bottleneck' : 'Bypassed', b3.x + b3.w / 2, b3.y + 12 + subH * 1.74, {
        font: `500 ${compact ? 8 : 9}px JetBrains Mono, monospace`,
        color: fp16Active ? C.red : C.muted,
        align: 'center'
      });
    }

    if (mode === 'compare') {
      const gap = 12;
      const laneH = (h - 24 - gap) / 2;
      drawLane(12, laneH, false);
      drawLane(12 + laneH + gap, laneH, true);
    } else if (mode === 'gguf') {
      drawLane(18, h - 36, false);
    } else {
      drawLane(18, h - 36, true);
    }
  });

  // =========================================================================
  // 2. FROST BLOCK ANATOMY & ASYMMETRY
  // =========================================================================
  const FROST_META = {
    frost3: {
      code: 'Type 160',
      bytes: '60 bytes / 128 weights',
      bpw: '3.75 bpw',
      formula: '2 + 10 + 48 = 60 B (60 × 8 / 128 = 3.75 bpw)',
      idxBytes: '10 B',
      idxName: '16 groups × 5-bit table idx',
      idxFlex: 10,
      wBytes: '48 B',
      wName: '128 weights × 3-bit lookup idx',
      wFlex: 48,
      idxDesc: '<strong>Group Table Indices (10 B):</strong> 16 groups × 5-bit codebook table index (<code>16 × 5 / 8 = 10 B</code>), selecting one of 32 learned codebooks inside the active bank.',
      wDesc: '<strong>3-Bit Lookup Indices (48 B):</strong> 128 weights × 3-bit lookup index (<code>128 × 3 / 8 = 48 B</code>). Decoded in shared memory straight into <code>K32</code> INT8 Tensor Cores.'
    },
    frost4: {
      code: 'Type 161',
      bytes: '74 bytes / 128 weights',
      bpw: '4.625 bpw',
      formula: '2 + 8 + 64 = 74 B (74 × 8 / 128 = 4.625 bpw)',
      idxBytes: '8 B',
      idxName: '16 groups × 4-bit table idx',
      idxFlex: 8,
      wBytes: '64 B',
      wName: '128 weights × signed 4-bit values',
      wFlex: 64,
      idxDesc: '<strong>Group Table Indices (8 B):</strong> 16 groups × 4-bit codebook table index (<code>16 × 4 / 8 = 8 B</code>), indexing 16 learned tables within the selected bank.',
      wDesc: '<strong>Signed 4-Bit Weights (64 B):</strong> 128 weights × signed 4-bit values (<code>128 × 4 / 8 = 64 B</code>), delivering higher fidelity for GPTAQ-calibrated weights and <code>down</code> projections.'
    },
    frost35: {
      code: 'Type 160 + 161',
      bytes: 'gate/up: 60 B · down: 74 B',
      bpw: '~4.04 bpw avg',
      formula: '2× FROST3 (3.75) + 1× FROST4 (4.625) ≈ 4.04 bpw (+0.29 bpw over FROST3)',
      idxBytes: '10 B / 8 B',
      idxName: 'gate,up: 5-bit · down: 4-bit',
      idxFlex: 9,
      wBytes: '48 B / 64 B',
      wName: 'gate,up: 3-bit · down: signed 4-bit',
      wFlex: 54,
      idxDesc: '<strong>Asymmetric Group Metadata:</strong> <code>gate</code> and <code>up</code> use FROST3 (10 B group indices) while <code>down</code> uses FROST4 (8 B group indices).',
      wDesc: '<strong>Asymmetric Precision Allocation:</strong> Spending +0.875 bpw exclusively on the residual-facing <code>down</code> projection recovers disproportionate accuracy at only ~0.29 bpw average cost.'
    }
  };

  function updateFrostUI() {
    const m = FROST_META[state.frostType];
    document.getElementById('frostTypeCode').textContent = m.code;
    document.getElementById('frostByteCount').textContent = m.bytes;
    document.getElementById('frostBpw').textContent = m.bpw;
    document.getElementById('byteFormula').textContent = m.formula;
    document.getElementById('segIdxBytes').textContent = m.idxBytes;
    document.getElementById('segIdxName').textContent = m.idxName;
    document.getElementById('segWeightBytes').textContent = m.wBytes;
    document.getElementById('segWeightName').textContent = m.wName;

    const segIdxEl = document.querySelector('.seg-idx');
    const segWEl = document.querySelector('.seg-weights');
    if (segIdxEl) segIdxEl.style.flex = String(m.idxFlex);
    if (segWEl) segWEl.style.flex = String(m.wFlex);

    document.getElementById('signBitVal').textContent = `${state.signBit} → Bank ${state.signBit}`;

    const detailEl = document.getElementById('frostSegDetail');
    if (state.selectedSeg === 'scale') {
      detailEl.innerHTML = `<strong>FP16 Block Scale (2 B):</strong> Single half-precision scale factor per 128 weights. Its <strong>sign bit (${state.signBit})</strong> selects <strong>Learned Codebook Bank ${state.signBit}</strong> from GGUF metadata (<code>tundra.frost.*</code>).`;
    } else if (state.selectedSeg === 'idx') {
      detailEl.innerHTML = m.idxDesc;
    } else {
      detailEl.innerHTML = m.wDesc;
    }

    document.querySelectorAll('.byte-seg').forEach(b => {
      b.classList.toggle('selected', b.dataset.seg === state.selectedSeg);
    });
  }

  // Build 16 group selector buttons
  const groupGrid = document.getElementById('groupGrid');
  if (groupGrid) {
    for (let g = 0; g < 16; g++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'grp-btn' + (g === 0 ? ' active' : '');
      btn.textContent = `G${g}`;
      btn.dataset.group = String(g);
      btn.addEventListener('click', () => {
        state.activeGroup = g;
        document.querySelectorAll('.grp-btn').forEach(el => el.classList.toggle('active', Number(el.dataset.group) === g));
        document.getElementById('activeGroupLabel').textContent = `Group ${g} · Weights w[${g * 8}..${g * 8 + 7}]`;
      });
      groupGrid.appendChild(btn);
    }
  }

  registerCanvas('frostCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const stacked = w < 460;
    const pad = stacked ? 10 : 18;
    const isF4 = state.frostType === 'frost4';
    const isF35 = state.frostType === 'frost35';
    const g = state.activeGroup;
    const bank = state.signBit;
    const tableBits = isF4 ? '4-bit' : isF35 ? '5b / 4b' : '5-bit';
    const wBits = isF4 ? 'signed 4-bit' : isF35 ? '3b / s4b' : '3-bit idx';
    const tblIdx = (g * 7 + bank * 5 + 3) % (isF4 ? 16 : 32);
    const vals = [-42, 19, -7, 63, 28, -51, 11, -34];

    if (stacked) {
      // Clean vertical 3-tier layout for narrow phones (344px) — zero crowding!
      const boxW = w - pad * 2;
      const gap = 16;
      const h0 = 104, h1 = 112, h2 = h - pad * 2 - h0 - h1 - gap * 2;
      const y0 = pad;
      const y1 = y0 + h0 + gap;
      const y2 = y1 + h1 + gap;

      // Vertical connectors
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, y0 + h0);
      ctx.lineTo(w / 2, y1);
      ctx.stroke();
      drawPacket(ctx, w / 2, y0 + h0 + gap * ((t * 0.9) % 1), 3, C.amber);

      ctx.strokeStyle = C.emerald;
      ctx.beginPath();
      ctx.moveTo(w / 2, y1 + h1);
      ctx.lineTo(w / 2, y2);
      ctx.stroke();
      drawPacket(ctx, w / 2, y1 + h1 + gap * ((t * 1.1 + 0.4) % 1), 3, C.emerald);

      // Tier 0: Block & Group
      drawBox(ctx, pad, y0, boxW, h0, { fill: C.panel, stroke: C.border, r: 9 });
      drawText(ctx, `BLOCK (128 W) · Group G${g} (w[${g * 8}..${g * 8 + 7}])`, pad + 10, y0 + 16, {
        font: '700 10px JetBrains Mono, monospace',
        color: C.cyan
      });
      drawBox(ctx, pad + 8, y0 + 28, boxW - 16, 28, { fill: 'rgba(251,191,36,0.14)', stroke: C.amber, r: 6 });
      drawText(ctx, `FP16 Sign = ${bank} → Selects Bank ${bank}`, w / 2, y0 + 42, {
        font: '700 10px JetBrains Mono, monospace',
        color: C.amber,
        align: 'center'
      });
      drawBox(ctx, pad + 8, y0 + 62, boxW - 16, 32, { fill: 'rgba(167,139,250,0.12)', stroke: C.violet, r: 6 });
      drawText(ctx, `Table #${tblIdx} (${tableBits}) · 8 × ${wBits}`, w / 2, y0 + 78, {
        font: '600 9.5px JetBrains Mono, monospace',
        color: C.text,
        align: 'center'
      });

      // Tier 1: Dual Codebook Banks side-by-side
      drawBox(ctx, pad, y1, boxW, h1, { fill: C.panel, stroke: C.border, r: 9 });
      drawText(ctx, 'tundra.frost.* LEARNED CODEBOOK BANKS', w / 2, y1 + 15, {
        font: '700 9.5px JetBrains Mono, monospace',
        color: C.cyanBright,
        align: 'center'
      });
      const bw = (boxW - 24) / 2;
      for (let b = 0; b < 2; b++) {
        const bx = pad + 8 + b * (bw + 8);
        const isActive = b === bank;
        drawBox(ctx, bx, y1 + 28, bw, h1 - 36, {
          fill: isActive ? 'rgba(56,189,248,0.16)' : 'rgba(255,255,255,0.02)',
          stroke: isActive ? C.cyanBright : 'rgba(148,184,232,0.16)',
          lw: isActive ? 1.8 : 1,
          r: 7
        });
        drawText(ctx, `BANK ${b}`, bx + bw / 2, y1 + 43, {
          font: '700 10px JetBrains Mono, monospace',
          color: isActive ? C.cyanBright : C.muted,
          align: 'center'
        });
        drawText(ctx, isActive ? `ACTIVE #${tblIdx}` : 'Standby', bx + bw / 2, y1 + 60, {
          font: '600 9px JetBrains Mono, monospace',
          color: isActive ? C.emerald : C.muted,
          align: 'center'
        });
        for (let k = 0; k < 6; k++) {
          const cw = (bw - 24) / 6;
          ctx.fillStyle = isActive ? 'rgba(56,189,248,0.55)' : 'rgba(148,184,232,0.12)';
          roundRect(ctx, bx + 8 + k * (cw + 1.5), y1 + h1 - 24, cw, 9, 2);
          ctx.fill();
        }
      }

      // Tier 2: Decoded 8 INT8 weights -> K32
      drawBox(ctx, pad, y2, boxW, h2, { fill: C.panel, stroke: C.emerald, r: 9 });
      drawText(ctx, 'DECODED IN SHARED MEM → K32 INT8', w / 2, y2 + 15, {
        font: '700 9.5px JetBrains Mono, monospace',
        color: C.emerald,
        align: 'center'
      });
      const cw = (boxW - 28) / 4;
      const rh = (h2 - 42) / 2;
      for (let i = 0; i < 8; i++) {
        const col = i % 4, row = Math.floor(i / 4);
        const vx = pad + 8 + col * (cw + 4);
        const vy = y2 + 28 + row * (rh + 4);
        const v = vals[(i + g + bank * 3) % vals.length];
        drawBox(ctx, vx, vy, cw, rh, { fill: 'rgba(52,211,153,0.14)', stroke: 'rgba(52,211,153,0.38)', r: 5 });
        drawText(ctx, `${v}`, vx + cw / 2, vy + rh / 2, {
          font: '700 10px JetBrains Mono, monospace',
          color: C.text,
          align: 'center'
        });
      }
      return;
    }

    // Desktop 3-column horizontal layout
    const gap = 24;
    const cW = (w - pad * 2 - gap * 2) / 3;
    const x0 = pad;
    const x1 = pad + cW + gap;
    const x2 = pad + (cW + gap) * 2;
    const boxY = 18;
    const boxH = h - 36;

    // Col 0: Active Group & Sign Bit
    drawBox(ctx, x0, boxY, cW, boxH, { fill: C.panel, stroke: C.border, r: 10 });
    drawText(ctx, 'BLOCK (128 W)', x0 + cW / 2, boxY + 18, {
      font: '700 11px JetBrains Mono, monospace',
      color: C.cyan,
      align: 'center'
    });

    const sbY = boxY + 34;
    drawBox(ctx, x0 + 10, sbY, cW - 20, 38, {
      fill: 'rgba(251, 191, 36, 0.14)',
      stroke: C.amber,
      r: 7
    });
    drawText(ctx, `FP16 Scale Sign = ${bank}`, x0 + cW / 2, sbY + 13, {
      font: '700 10.5px JetBrains Mono, monospace',
      color: C.amber,
      align: 'center'
    });
    drawText(ctx, `Selects Bank ${bank}`, x0 + cW / 2, sbY + 28, {
      font: '500 9.5px Inter, sans-serif',
      color: C.soft,
      align: 'center'
    });

    const gY = sbY + 50;
    const gH = boxH - 96;
    drawBox(ctx, x0 + 10, gY, cW - 20, gH, {
      fill: 'rgba(167, 139, 250, 0.12)',
      stroke: C.violet,
      r: 7
    });
    drawText(ctx, `Group G${g} (8 weights)`, x0 + cW / 2, gY + 18, {
      font: '700 10.5px JetBrains Mono, monospace',
      color: C.violet,
      align: 'center'
    });
    drawText(ctx, `Table Idx: #${tblIdx} (${tableBits})`, x0 + cW / 2, gY + 38, {
      font: '600 10px JetBrains Mono, monospace',
      color: C.text,
      align: 'center'
    });
    drawText(ctx, `Payload: 8 × ${wBits}`, x0 + cW / 2, gY + 56, {
      font: '500 9.5px JetBrains Mono, monospace',
      color: C.soft,
      align: 'center'
    });
    drawText(ctx, `w[${g * 8}..${g * 8 + 7}]`, x0 + cW / 2, gY + gH - 14, {
      font: '600 10px JetBrains Mono, monospace',
      color: C.cyan,
      align: 'center'
    });

    // Col 1: Dual Learned Codebook Banks in Shared Memory
    drawBox(ctx, x1, boxY, cW, boxH, { fill: C.panel, stroke: C.border, r: 10 });
    drawText(ctx, 'tundra.frost.* BANKS', x1 + cW / 2, boxY + 18, {
      font: '700 11px JetBrains Mono, monospace',
      color: C.cyanBright,
      align: 'center'
    });

    const bankH = (boxH - 48) / 2;
    for (let b = 0; b < 2; b++) {
      const by = boxY + 32 + b * (bankH + 8);
      const isActive = b === bank;
      drawBox(ctx, x1 + 10, by, cW - 20, bankH, {
        fill: isActive ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255,255,255,0.02)',
        stroke: isActive ? C.cyanBright : 'rgba(148,184,232,0.16)',
        lw: isActive ? 1.8 : 1,
        r: 8
      });
      drawText(ctx, `CODEBOOK BANK ${b}`, x1 + cW / 2, by + 16, {
        font: '700 10.5px JetBrains Mono, monospace',
        color: isActive ? C.cyanBright : C.muted,
        align: 'center'
      });
      drawText(ctx, isActive ? `ACTIVE · Table #${tblIdx}` : 'Standby Bank', x1 + cW / 2, by + 34, {
        font: '600 9.5px JetBrains Mono, monospace',
        color: isActive ? C.emerald : C.muted,
        align: 'center'
      });

      const nCells = 8;
      const cellW = (cW - 36 - (nCells - 1) * 3) / nCells;
      const cy = by + bankH - 22;
      for (let k = 0; k < nCells; k++) {
        const hl = isActive && ((Math.floor(t * 4) + k + g) % 4 === 0);
        ctx.fillStyle = isActive
          ? (hl ? C.cyanBright : 'rgba(56, 189, 248, 0.35)')
          : 'rgba(148, 184, 232, 0.1)';
        roundRect(ctx, x1 + 18 + k * (cellW + 3), cy, cellW, 12, 2);
        ctx.fill();
      }
    }

    // Col 2: Shared Memory -> INT8 K32 Tensor Core Feed
    drawBox(ctx, x2, boxY, cW, boxH, { fill: C.panel, stroke: C.emerald, r: 10 });
    drawText(ctx, 'DECODED → K32 INT8', x2 + cW / 2, boxY + 18, {
      font: '700 11px JetBrains Mono, monospace',
      color: C.emerald,
      align: 'center'
    });

    const rowH = (boxH - 68) / 4;
    for (let i = 0; i < 8; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const vx = x2 + 10 + col * ((cW - 26) / 2 + 6);
      const vy = boxY + 34 + row * (rowH + 3);
      const vw = (cW - 26) / 2;
      const v = vals[(i + g + bank * 3) % vals.length];
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.5 + i * 0.6);

      drawBox(ctx, vx, vy, vw, rowH - 2, {
        fill: `rgba(52, 211, 153, ${0.08 + pulse * 0.12})`,
        stroke: 'rgba(52, 211, 153, 0.35)',
        r: 5
      });
      drawText(ctx, `w${g * 8 + i}:${v}`, vx + vw / 2, vy + (rowH - 2) / 2, {
        font: '600 9.5px JetBrains Mono, monospace',
        color: C.text,
        align: 'center'
      });
    }

    drawText(ctx, 'Zero FP16 Register Detour', x2 + cW / 2, boxY + boxH - 14, {
      font: '600 9.5px JetBrains Mono, monospace',
      color: C.cyan,
      align: 'center'
    });

    const activeBankY = boxY + 32 + bank * (bankH + 8) + bankH * 0.5;
    ctx.strokeStyle = C.amber;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x0 + cW - 10, sbY + 19);
    ctx.bezierCurveTo(x0 + cW + gap * 0.5, sbY + 19, x1 - gap * 0.5, activeBankY, x1 + 10, activeBankY);
    ctx.stroke();

    const p1 = (t * 0.85) % 1;
    drawPacket(ctx, x0 + cW - 10 + (x1 + 10 - (x0 + cW - 10)) * p1, (sbY + 19) * (1 - p1) + activeBankY * p1, 3, C.amber);

    ctx.strokeStyle = C.violet;
    ctx.beginPath();
    ctx.moveTo(x0 + cW - 10, gY + gH * 0.5);
    ctx.bezierCurveTo(x0 + cW + gap * 0.5, gY + gH * 0.5, x1 - gap * 0.5, activeBankY + 10, x1 + 10, activeBankY + 10);
    ctx.stroke();

    ctx.strokeStyle = C.emerald;
    ctx.beginPath();
    ctx.moveTo(x1 + cW - 10, activeBankY);
    ctx.lineTo(x2, boxY + boxH * 0.5);
    ctx.stroke();
    const p2 = (t * 1.05 + 0.3) % 1;
    drawPacket(ctx, x1 + cW - 10 + (x2 - (x1 + cW - 10)) * p2, activeBankY * (1 - p2) + (boxY + boxH * 0.5) * p2, 3.2, C.emerald);
  });

  // =========================================================================
  // 2B. ASYMMETRIC FROST3.5 RESIDUAL STREAM CANVAS
  // =========================================================================
  registerCanvas('asymCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 520;
    const isAsym = state.asymMode === 'asym';
    const pad = compact ? 10 : 20;

    // Residual Stream highway across top
    const resY = 34;
    ctx.strokeStyle = isAsym ? C.emerald : C.red;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pad, resY);
    for (let x = pad; x <= w - pad; x += 6) {
      // After the '+' merge point (around 72% width), add noise wave if uniform FROST3
      const mergeX = pad + (w - pad * 2) * 0.72;
      let dy = 0;
      if (x > mergeX) {
        const amp = isAsym ? 1.0 : 7.5;
        dy = Math.sin((x - mergeX) * 0.14 - t * 6.5) * amp;
      }
      ctx.lineTo(x, resY + dy);
    }
    ctx.stroke();

    drawText(ctx, 'RESIDUAL STREAM (propagates to all downstream layers)', pad, 15, {
      font: `700 ${compact ? 9 : 10.5}px JetBrains Mono, monospace`,
      color: isAsym ? C.emerald : C.red
    });

    // Expert FFN boxes below
    const yBox = 72;
    const bH = h - yBox - 18;
    const usableW = w - pad * 2;
    const b1x = pad + usableW * 0.06;
    const b1w = usableW * 0.24;
    const b2x = pad + usableW * 0.37;
    const b2w = usableW * 0.21;
    const b3x = pad + usableW * 0.65;
    const b3w = usableW * 0.27;

    // Branch down from residual stream into gate/up
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(b1x + b1w * 0.3, resY);
    ctx.lineTo(b1x + b1w * 0.3, yBox);
    ctx.stroke();

    // Box 1: gate & up (FROST3)
    drawBox(ctx, b1x, yBox, b1w, bH, {
      fill: 'rgba(56, 189, 248, 0.11)',
      stroke: C.cyan,
      r: 9
    });
    drawText(ctx, 'gate & up', b1x + b1w / 2, yBox + 20, {
      font: `700 ${compact ? 10 : 12}px JetBrains Mono, monospace`,
      color: C.cyan,
      align: 'center'
    });
    drawText(ctx, 'FROST3 (3.75 bpw)', b1x + b1w / 2, yBox + 38, {
      font: `600 ${compact ? 8.5 : 10}px JetBrains Mono, monospace`,
      color: C.text,
      align: 'center'
    });
    drawText(ctx, 'Noise stays internal', b1x + b1w / 2, yBox + bH - 16, {
      font: `500 ${compact ? 8.5 : 9.5}px Inter, sans-serif`,
      color: C.soft,
      align: 'center'
    });

    // Arrow 1 -> 2
    ctx.strokeStyle = C.soft;
    ctx.beginPath();
    ctx.moveTo(b1x + b1w, yBox + bH / 2);
    ctx.lineTo(b2x, yBox + bH / 2);
    ctx.stroke();
    const pA = (t * 0.9) % 1;
    drawPacket(ctx, b1x + b1w + (b2x - (b1x + b1w)) * pA, yBox + bH / 2, 2.8, C.cyan);

    // Box 2: Nonlinear Activation
    drawBox(ctx, b2x, yBox + 10, b2w, bH - 20, {
      fill: 'rgba(167, 139, 250, 0.12)',
      stroke: C.violet,
      r: 9
    });
    drawText(ctx, 'Nonlinear', b2x + b2w / 2, yBox + bH * 0.42, {
      font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.violet,
      align: 'center'
    });
    drawText(ctx, 'Activation', b2x + b2w / 2, yBox + bH * 0.62, {
      font: `600 ${compact ? 9 : 10}px Inter, sans-serif`,
      color: C.soft,
      align: 'center'
    });

    // Arrow 2 -> 3
    ctx.strokeStyle = C.soft;
    ctx.beginPath();
    ctx.moveTo(b2x + b2w, yBox + bH / 2);
    ctx.lineTo(b3x, yBox + bH / 2);
    ctx.stroke();
    drawPacket(ctx, b2x + b2w + (b3x - (b2x + b2w)) * ((pA + 0.4) % 1), yBox + bH / 2, 2.8, C.violet);

    // Box 3: down projection
    const downCol = isAsym ? C.emerald : C.red;
    drawBox(ctx, b3x, yBox, b3w, bH, {
      fill: isAsym ? 'rgba(52, 211, 153, 0.14)' : 'rgba(248, 113, 113, 0.14)',
      stroke: downCol,
      lw: 1.8,
      r: 9
    });
    drawText(ctx, 'down projection', b3x + b3w / 2, yBox + 20, {
      font: `700 ${compact ? 10 : 12}px JetBrains Mono, monospace`,
      color: downCol,
      align: 'center'
    });
    drawText(ctx, isAsym ? 'FROST4 (4.625 bpw)' : 'FROST3 (3.75 bpw)', b3x + b3w / 2, yBox + 38, {
      font: `700 ${compact ? 8.5 : 10.5}px JetBrains Mono, monospace`,
      color: C.text,
      align: 'center'
    });
    drawText(
      ctx,
      isAsym ? '+0.875 bpw shields stream' : 'Noise leaks into stream!',
      b3x + b3w / 2,
      yBox + bH - 16,
      {
        font: `600 ${compact ? 8.5 : 9.5}px Inter, sans-serif`,
        color: isAsym ? C.emerald : C.amber,
        align: 'center'
      }
    );

    // Merge line up into Residual Stream + node
    const mergeX = pad + usableW * 0.72;
    ctx.strokeStyle = downCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mergeX, yBox);
    ctx.lineTo(mergeX, resY);
    ctx.stroke();

    const pUp = (t * 1.1) % 1;
    drawPacket(ctx, mergeX, yBox - (yBox - resY) * pUp, 3.2, downCol);

    // Sum circle (+)
    ctx.fillStyle = C.bg;
    ctx.strokeStyle = downCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mergeX, resY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawText(ctx, '+', mergeX, resY + 0.5, {
      font: '700 13px JetBrains Mono, monospace',
      color: downCol,
      align: 'center'
    });

    // Downstream status tag
    drawText(
      ctx,
      isAsym ? 'CLEAN STREAM' : 'DRIFT PROPAGATES',
      w - pad,
      resY + 19,
      {
        font: `700 ${compact ? 8.5 : 10}px JetBrains Mono, monospace`,
        color: isAsym ? C.emerald : C.red,
        align: 'right'
      }
    );
  });

  // =========================================================================
  // 3. FIDELITY BENCHMARK VISUALIZER (Bars + Pareto SVG + Softmax Flip)
  // =========================================================================
  const FID_DATA = {
    main: [
      { name: 'FROST4 (GPTAQ)', shard: '20.46 GB', gb: 20.46, flips: 94, p90: 9, cvar: 0.4259, tv: '0.03309', color: 'linear-gradient(90deg, #10b981, #34d399)', hex: '#34d399', frost: true },
      { name: 'UD-IQ4_XS (Baseline)', shard: '19.11 GB', gb: 19.11, flips: 125, p90: 12, cvar: 0.4761, tv: '0.03637', color: 'linear-gradient(90deg, #64748b, #94a3b8)', hex: '#94a3b8', frost: false },
      { name: 'FROST3.5 (Sweet Spot)', shard: '18.28 GB', gb: 18.28, flips: 162, p90: 11, cvar: 0.4973, tv: null, color: 'linear-gradient(90deg, #0284c7, #38bdf8)', hex: '#38bdf8', frost: true },
      { name: 'FROST3', shard: '17.18 GB', gb: 17.18, flips: 194, p90: 17, cvar: 0.5535, tv: null, color: 'linear-gradient(90deg, #7c3aed, #a78bfa)', hex: '#a78bfa', frost: true },
      { name: 'IQ3_S (Conv. 3-bit)', shard: '3-bit', gb: null, flips: 248, p90: null, cvar: null, tv: null, color: 'linear-gradient(90deg, #d97706, #fbbf24)', hex: '#fbbf24', frost: false },
      { name: 'IQ3_XXS (Conv. 3-bit)', shard: '3-bit', gb: null, flips: 305, p90: null, cvar: null, tv: null, color: 'linear-gradient(90deg, #dc2626, #f87171)', hex: '#f87171', frost: false }
    ],
    holdout: [
      { name: 'FROST4 (GPTAQ)', shard: '20.46 GB', gb: 20.46, flips: 17, p90: 0, cvar: 0.3968, tv: '0.03101', color: 'linear-gradient(90deg, #10b981, #34d399)', hex: '#34d399', frost: true },
      { name: 'UD-IQ4_XS (Baseline)', shard: '19.11 GB', gb: 19.11, flips: 22, p90: 2, cvar: 0.4455, tv: '0.03342', color: 'linear-gradient(90deg, #64748b, #94a3b8)', hex: '#94a3b8', frost: false },
      { name: 'FROST3.5 (Sweet Spot)', shard: '18.28 GB', gb: 18.28, flips: 31, p90: 3, cvar: 0.4878, tv: null, color: 'linear-gradient(90deg, #0284c7, #38bdf8)', hex: '#38bdf8', frost: true },
      { name: 'FROST3', shard: '17.18 GB', gb: 17.18, flips: 39, p90: 4, cvar: 0.5127, tv: null, color: 'linear-gradient(90deg, #7c3aed, #a78bfa)', hex: '#a78bfa', frost: true }
    ]
  };

  function renderFidelity() {
    const barsEl = document.getElementById('fidBarsView');
    const paretoEl = document.getElementById('fidParetoView');
    const titleEl = document.getElementById('fidChartTitle');
    const subEl = document.getElementById('fidChartSub');

    const splitLabel = state.fidSplit === 'main' ? 'Main · 24,249 Positions' : 'Holdout · 7,738 Positions';

    if (state.fidMetric === 'pareto') {
      barsEl.classList.add('hidden');
      paretoEl.classList.remove('hidden');
      titleEl.textContent = `Main Shard Size (GB) vs. 1-Nat Strong Flips (${splitLabel})`;
      subEl.textContent = 'Lower-left = smaller & higher fidelity';
      renderParetoSvg();
      return;
    }

    barsEl.classList.remove('hidden');
    paretoEl.classList.add('hidden');

    const rows = FID_DATA[state.fidSplit].filter(r =>
      state.fidMetric === 'flips' ? r.flips !== null : r.cvar !== null
    );

    if (state.fidMetric === 'flips') {
      titleEl.textContent = `1-Nat Strong Disagreements (${splitLabel})`;
      subEl.textContent = 'Lower = fewer confident token flips vs BF16';
    } else {
      titleEl.textContent = `CVaR 1% Worst-Tail TV Distance (${splitLabel})`;
      subEl.textContent = 'Lower = smaller worst-1% outlier drift';
    }

    const maxVal = state.fidMetric === 'flips'
      ? Math.max(...rows.map(r => r.flips))
      : Math.max(...rows.map(r => r.cvar));

    barsEl.innerHTML = rows.map(r => {
      const val = state.fidMetric === 'flips' ? r.flips : r.cvar;
      const pct = Math.max(12, (val / maxVal) * 100);
      const extra = state.fidMetric === 'flips'
        ? (r.p90 !== null ? ` (${r.p90} at p≥0.90)` : '')
        : (r.tv ? ` · Mean TV ${r.tv}` : '');
      const displayVal = state.fidMetric === 'flips' ? `${r.flips} flips` : r.cvar.toFixed(4);
      return `
        <div class="fid-bar-row">
          <div class="fid-bar-meta">
            <span class="fid-name">
              <span>${r.name}</span>
              <span class="fid-shard-tag">${r.shard}</span>
            </span>
            <span class="fid-val" style="color:${r.hex}">${displayVal}<span class="muted">${extra}</span></span>
          </div>
          <div class="fid-track">
            <div class="fid-fill" style="width:${pct.toFixed(1)}%; background:${r.color};">${r.frost ? 'FROST' : ''}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderParetoSvg() {
    const svg = document.getElementById('paretoSvg');
    if (!svg) return;
    const rows = FID_DATA[state.fidSplit].filter(r => r.gb !== null);
    const W = 640, H = 330;
    const padL = 62, padR = 28, padT = 26, padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const minGB = 16.8, maxGB = 21.0;
    const maxFlips = state.fidSplit === 'main' ? 220 : 45;
    const minFlips = state.fidSplit === 'main' ? 75 : 10;

    const sx = gb => padL + ((gb - minGB) / (maxGB - minGB)) * plotW;
    const sy = fl => padT + plotH - ((fl - minFlips) / (maxFlips - minFlips)) * plotH;

    // Grid lines
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      const v = Math.round(maxFlips - ((maxFlips - minFlips) * i) / 4);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(148,184,232,0.12)" />`;
      grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#6f84a3" font-size="11" font-family="JetBrains Mono, monospace">${v}</text>`;
    }
    [17, 18, 19, 20, 21].forEach(gb => {
      const x = sx(gb);
      grid += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="rgba(148,184,232,0.09)" />`;
      grid += `<text x="${x}" y="${H - padB + 18}" text-anchor="middle" fill="#6f84a3" font-size="11" font-family="JetBrains Mono, monospace">${gb} GB</text>`;
    });

    // FROST Pareto curve connecting FROST3 -> FROST3.5 -> FROST4
    const frostPts = rows.filter(r => r.frost).sort((a, b) => a.gb - b.gb);
    const poly = frostPts.map(p => `${sx(p.gb).toFixed(1)},${sy(p.flips).toFixed(1)}`).join(' ');

    // 262K All-VRAM threshold line around 18.6 GB
    const threshX = sx(18.7);
    const threshLine = `
      <line x1="${threshX}" y1="${padT}" x2="${threshX}" y2="${H - padB}" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="5 4" />
      <text x="${threshX - 6}" y="${padT + 14}" text-anchor="end" fill="#38bdf8" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">← 262K All-VRAM Fits</text>
    `;

    const dots = rows.map(r => {
      const cx = sx(r.gb);
      const cy = sy(r.flips);
      let labelDx = 12, labelDy = 4, anchor = 'start';
      if (r.name.startsWith('FROST4')) { labelDx = -12; anchor = 'end'; labelDy = 4; }
      else if (r.name.startsWith('FROST3.5')) { labelDx = -12; anchor = 'end'; labelDy = 14; }
      else if (r.name.includes('UD-IQ4')) { labelDx = 12; anchor = 'start'; labelDy = 14; }
      return `
        <g>
          <circle cx="${cx}" cy="${cy}" r="9" fill="${r.hex}" fill-opacity="0.18" />
          <circle cx="${cx}" cy="${cy}" r="5.5" fill="${r.hex}" stroke="#070b12" stroke-width="1.5" />
          <text x="${cx + labelDx}" y="${cy + labelDy}" text-anchor="${anchor}" fill="${r.hex}" font-size="11.5" font-weight="700" font-family="JetBrains Mono, monospace">${r.name.split(' ')[0]} (${r.flips})</text>
          <text x="${cx + labelDx}" y="${cy + labelDy + 13}" text-anchor="${anchor}" fill="#9fb2cc" font-size="10" font-family="JetBrains Mono, monospace">${r.shard}</text>
        </g>
      `;
    }).join('');

    svg.innerHTML = `
      ${grid}
      ${threshLine}
      <polyline points="${poly}" fill="none" stroke="#34d399" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}
      <text x="${W / 2}" y="${H - 8}" text-anchor="middle" fill="#9fb2cc" font-size="11.5" font-family="Inter, sans-serif">Main Shard Size (GB)</text>
      <text x="16" y="${H / 2}" text-anchor="middle" fill="#9fb2cc" font-size="11.5" font-family="Inter, sans-serif" transform="rotate(-90 16 ${H / 2})">1-Nat Strong Flips</text>
    `;
  }

  // Mini Softmax 1-Nat Flip Animation
  registerCanvas('softmaxCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const cycle = ((t - state.softmaxT) * 0.28) % 1;
    // Phase 0..0.35: BF16 clean; 0.35..0.8: naive quant drifts & flips; 0.8..1.0: hold
    const drift = cycle < 0.25 ? 0 : Math.min(1, (cycle - 0.25) / 0.45);
    const flipped = drift > 0.68;

    const pWinBF16 = 0.72;
    const pRunBF16 = 0.21; // ratio 3.43x > e (2.718x) = >1 nat!
    const pWinQ = pWinBF16 - drift * 0.34; // drops to 0.38
    const pRunQ = pRunBF16 + drift * 0.32; // rises to 0.53 -> FLIP!

    const pad = 8;
    const labelW = 86;
    const barMax = Math.max(40, w - labelW - 56);

    function drawBar(y, lbl, pct, col, highlight) {
      drawText(ctx, lbl, pad, y + 9, {
        font: '600 10.5px JetBrains Mono, monospace',
        color: highlight ? col : C.soft
      });
      drawBox(ctx, labelW, y, barMax, 18, { fill: 'rgba(255,255,255,0.05)', r: 4 });
      drawBox(ctx, labelW, y, Math.max(4, barMax * pct), 18, { fill: col, r: 4 });
      drawText(ctx, `${Math.round(pct * 100)}%`, labelW + barMax + 8, y + 9, {
        font: '700 10.5px JetBrains Mono, monospace',
        color: col
      });
    }

    drawText(ctx, 'BF16 Ref (3.4× margin > 1 nat)', pad, 12, {
      font: '700 10px JetBrains Mono, monospace',
      color: C.cyan
    });
    drawBar(22, 'Token A (#1)', pWinBF16, C.cyan, true);

    drawText(ctx, flipped ? 'Quantized: CONFIDENT FLIP!' : 'Quantized (drifting...)', pad, 56, {
      font: '700 10px JetBrains Mono, monospace',
      color: flipped ? C.red : C.amber
    });
    drawBar(66, 'Token A', pWinQ, flipped ? C.muted : C.emerald, !flipped);
    drawBar(90, 'Token B', pRunQ, flipped ? C.red : C.amber, flipped);
  });

  // =========================================================================
  // 4. 24 GB VRAM PACKING TANK & 3-TIER HIERARCHY + ARCHIVE SIMULATOR
  // =========================================================================
  const VRAM_PROFILES = {
    frost3: {
      title: 'FROST3 — 262,144-tok INT8 KV (All-VRAM)',
      meta: '17.18 GB shard · DFlash-2 (~212 MB) · 10,240 experts on GPU',
      badge: 'PASS · +1,745 MB FREE',
      badgeClass: 'emerald',
      peak: '22,377 MB',
      free: '~1,745 MB',
      freeNum: 1745,
      pass: true,
      ctx: '262,144 tok',
      speed: 'All-VRAM max headroom',
      explain: 'Fits the full 262,144-token INT8 KV cache at 22,377 MB peak (~1,745 MB free headroom), and even fits 229,376 tokens in FP16 KV (24,169 MB).',
      streamActive: false,
      segments: [
        { label: 'FROST3 Weights (17.18 GB)', mb: 17592, col: '#38bdf8' },
        { label: '262K INT8 KV Cache', mb: 3800, col: '#34d399' },
        { label: 'DFlash-2 + Graphs', mb: 985, col: '#a78bfa' }
      ]
    },
    frost35: {
      title: 'FROST3.5 — 262,144-tok INT8 KV (All-VRAM Sweet Spot)',
      meta: '18.28 GB shard · DFlash-2 (~212 MB) · 10,240 experts on GPU',
      badge: 'PASS · +569 MB FREE',
      badgeClass: 'emerald',
      peak: '23,553 MB',
      free: '~569 MB',
      freeNum: 569,
      pass: true,
      ctx: '262,144 tok',
      speed: '189.6–238 tok/s',
      explain: 'Fits the full 262,144-token INT8 KV cache entirely on GPU at 23,553 MB peak (~569 MB free at 261,888 tok; ~1,052 MB free & 19.6 GB host RAM on 21K workloads). Still decodes at 189.6 tok/s after 261,888 tokens (224–238 tok/s shorter).',
      streamActive: false,
      segments: [
        { label: 'FROST3.5 Weights (18.28 GB)', mb: 18719, col: '#38bdf8' },
        { label: '262K INT8 KV Cache', mb: 3849, col: '#34d399' },
        { label: 'DFlash-2 + Graphs', mb: 985, col: '#a78bfa' }
      ]
    },
    'frost4-naive': {
      title: 'FROST4 Naive All-VRAM — 131,072-tok INT8 KV',
      meta: '20.46 GB shard · All KV forced in VRAM · Breaches 512 MB floor',
      badge: 'FAIL · ONLY ~304 MB FREE',
      badgeClass: 'red',
      peak: '24,285 MB',
      free: '~304 MB',
      freeNum: 304,
      pass: false,
      ctx: '131,072 tok',
      speed: 'OOM Risk (<512 MB)',
      explain: 'Packing FROST4 (20.46 GB) + 131K INT8 KV entirely in VRAM peaks at 24,285 MB — leaving only ~304 MB free on a 24,122 MB card and failing the 512 MB operational safety floor.',
      streamActive: false,
      segments: [
        { label: 'FROST4 Weights (20.46 GB)', mb: 20951, col: '#f87171' },
        { label: '131K INT8 KV (All-VRAM)', mb: 2349, col: '#fbbf24' },
        { label: 'DFlash-2 + Graphs', mb: 518, col: '#a78bfa' }
      ]
    },
    'frost4-stream': {
      title: 'FROST4 + Host-RAM Streamed KV (--kv-resident 65536)',
      meta: '20.46 GB shard · All 10,240 experts pinned on GPU · 2.58 GB Pinned RAM KV',
      badge: 'PASS · +756 MB FREE',
      badgeClass: 'emerald',
      peak: '23,366 MB',
      free: '~756 MB',
      freeNum: 756,
      pass: true,
      ctx: '262,144 tok',
      speed: '195.6–226.8 tok/s',
      explain: 'Keeps all 10,240 routed experts pinned on GPU and streams only older KV pages between ~990 MB hot VRAM and 2.58 GB cudaHostAlloc pinned RAM. Unlocks full 262K context with ~756 MB free VRAM (23.3 GB host RAM), 195.6–226.8 tok/s decode, and 5,012–5,676 tok/s prefill!',
      streamActive: true,
      segments: [
        { label: 'FROST4 (10,240 Experts Pinned)', mb: 20951, col: '#38bdf8' },
        { label: 'Hot KV Window (~990 MB)', mb: 990, col: '#34d399' },
        { label: 'DFlash-2 + Graphs', mb: 1425, col: '#a78bfa' }
      ]
    }
  };

  function renderVramProfile() {
    const p = VRAM_PROFILES[state.vramProfile];
    document.getElementById('vramProfileTitle').textContent = p.title;
    document.getElementById('vramProfileMeta').textContent = p.meta;

    const badge = document.getElementById('vramStatusBadge');
    badge.textContent = p.badge;
    badge.className = `status-badge ${p.badgeClass}`;

    document.getElementById('vramPeakVal').textContent = p.peak;
    const freeEl = document.getElementById('vramFreeVal');
    freeEl.textContent = p.free;
    freeEl.className = `kpi-val mono ${p.pass ? 'emerald' : 'red'}`;
    document.getElementById('vramCtxVal').textContent = p.ctx;
    document.getElementById('vramSpeedVal').textContent = p.speed;
    document.getElementById('vramExplain').textContent = p.explain;

    // Visual scaling: Top 13% of tank represents the 512 MB safety floor so pass vs fail is unmistakably legible
    const freePct = p.pass
      ? Math.min(28, 15.5 + ((p.freeNum - 512) / 1400) * 12)
      : Math.max(4.5, (p.freeNum / 512) * 11);
    const usedPct = 100 - freePct;

    const freeText = document.getElementById('tankFreeText');
    freeText.textContent = `${p.free} free`;
    freeText.className = `free-readout mono ${p.pass ? '' : 'danger'}`;

    const stackEl = document.getElementById('tankStack');
    stackEl.style.height = `${usedPct.toFixed(1)}%`;
    stackEl.innerHTML = p.segments.map(seg => {
      return `
        <div class="tank-seg" style="flex:${seg.mb} 1 0; background:${seg.col};">
          <span>${seg.label}</span>
          <span>${seg.mb.toLocaleString()} MB</span>
        </div>
      `;
    }).join('');
  }

  // 3-Tier Memory Hierarchy Canvas
  registerCanvas('hierarchyCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 380;
    const pad = 12;
    const streaming = state.vramProfile === 'frost4-stream';

    const tiers = [
      { y: 12, h: 62, title: 'GPU GDDR6X (~936 GB/s)', sub: '10,240 Experts Pinned + Q8_0 + Active KV + DFlash-2', col: C.cyan, fill: 'rgba(56, 189, 248, 0.12)' },
      { y: 88, h: 58, title: 'Host System RAM (--ple-io ram)', sub: streaming ? '10.73 GB N-gram + 2.58 GB Pinned KV (LIVE DMA)' : '10.73 GB IQ4_NL N-gram + cudaHostAlloc Archive', col: C.violet, fill: 'rgba(167, 139, 250, 0.12)' },
      { y: 158, h: 48, title: 'Host CPU (tundra-vision)', sub: 'mmproj-F16 (~858 MB) · 0 MB VRAM · 1.15 s median', col: C.amber, fill: 'rgba(251, 191, 36, 0.10)' },
      { y: 216, h: 38, title: 'NVMe / SSD Storage', sub: 'LOCKED OFF (--conversation-spill-mib 0) · 0 B/s', col: C.red, fill: 'rgba(248, 113, 113, 0.06)', locked: true }
    ];

    // Draw PCIe bus between GPU and Host RAM
    const busX = w - (compact ? 42 : 76);
    ctx.strokeStyle = streaming ? C.emerald : 'rgba(167, 139, 250, 0.45)';
    ctx.lineWidth = streaming ? 2.5 : 1.6;
    ctx.beginPath();
    ctx.moveTo(busX, 74);
    ctx.lineTo(busX, 88);
    ctx.stroke();

    // Animated packets on GPU internal bus + PCIe
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.8 + i * 0.25) % 1;
      drawPacket(ctx, pad + 18 + p * (w - pad * 2 - 36), 66, 2.6, C.cyanBright);
    }

    if (streaming) {
      // Bidirectional KV page streaming over PCIe DMA
      const pUp = (t * 1.3) % 1;
      const pDn = (t * 1.3 + 0.5) % 1;
      drawPacket(ctx, busX - 6, 88 - pUp * 16, 3.2, C.emerald);
      drawPacket(ctx, busX + 6, 72 + pDn * 16, 3.2, C.violet);
    }

    tiers.forEach(tr => {
      drawBox(ctx, pad, tr.y, w - pad * 2, tr.h, {
        fill: tr.fill,
        stroke: tr.col,
        lw: tr.locked ? 1 : 1.4,
        r: 9
      });
      drawText(ctx, tr.title, pad + 11, tr.y + (tr.locked ? 13 : 19), {
        font: `700 ${compact ? 10 : 11.5}px JetBrains Mono, monospace`,
        color: tr.col
      });
      drawText(ctx, tr.sub, pad + 11, tr.y + (tr.locked ? 27 : 38), {
        font: `500 ${compact ? 9 : 10.5}px Inter, sans-serif`,
        color: tr.locked ? C.red : C.soft
      });
    });
  });

  // Archive Park & Restore Simulator Canvas
  registerCanvas('archiveCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 460;
    const pad = compact ? 10 : 18;

    // 7-second looping animation (0..2.2s Park 60.4ms, 2.2..4.2s Parked in Pinned RAM, 4.2..6.2s Restore 19.3ms, 6.2..7.2s TTFT comparison)
    const elapsed = (t - state.archiveSimTime) % 7.5;
    const phase = elapsed < 2.2 ? 0 : elapsed < 3.6 ? 1 : elapsed < 5.6 ? 2 : 3;

    // Left Box: RTX 3090 VRAM | Right Box: cudaHostAlloc Pinned RAM
    const boxW = compact ? (w - pad * 2 - 44) / 2 : 175;
    const boxH = 74;
    const topY = 14;
    const leftX = pad;
    const rightX = w - pad - boxW;

    drawBox(ctx, leftX, topY, boxW, boxH, {
      fill: 'rgba(56, 189, 248, 0.1)',
      stroke: C.cyan,
      r: 9
    });
    drawText(ctx, 'RTX 3090 VRAM', leftX + boxW / 2, topY + 18, {
      font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.cyan,
      align: 'center'
    });
    drawText(
      ctx,
      phase === 1 ? 'Slot Freed for Conv B' : '4,648 tok (55.0 MB)',
      leftX + boxW / 2,
      topY + 42,
      {
        font: `600 ${compact ? 8.5 : 10}px JetBrains Mono, monospace`,
        color: phase === 1 ? C.emerald : C.text,
        align: 'center'
      }
    );
    drawText(ctx, phase === 3 ? '265.6 tok/s decode' : 'INT8 KV State', leftX + boxW / 2, topY + 59, {
      font: `500 ${compact ? 8.5 : 9.5}px Inter, sans-serif`,
      color: C.soft,
      align: 'center'
    });

    drawBox(ctx, rightX, topY, boxW, boxH, {
      fill: 'rgba(167, 139, 250, 0.1)',
      stroke: C.violet,
      r: 9
    });
    drawText(ctx, 'PINNED HOST RAM', rightX + boxW / 2, topY + 18, {
      font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.violet,
      align: 'center'
    });
    drawText(ctx, 'cudaHostAlloc Slab', rightX + boxW / 2, topY + 42, {
      font: `600 ${compact ? 8.5 : 10}px JetBrains Mono, monospace`,
      color: C.text,
      align: 'center'
    });
    drawText(ctx, '0 Disk Writes', rightX + boxW / 2, topY + 59, {
      font: `600 ${compact ? 8.5 : 9.5}px JetBrains Mono, monospace`,
      color: C.emerald,
      align: 'center'
    });

    // PCIe bridge line
    const midY = topY + boxH / 2;
    ctx.strokeStyle = phase === 0 ? C.violet : phase === 2 ? C.emerald : C.border;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(leftX + boxW, midY);
    ctx.lineTo(rightX, midY);
    ctx.stroke();

    const midX = (leftX + boxW + rightX) / 2;
    if (phase === 0) {
      const p = elapsed / 2.2;
      drawPacket(ctx, leftX + boxW + (rightX - (leftX + boxW)) * p, midY, 4, C.violet);
      drawText(ctx, 'PARK → 60.4 ms', midX, midY - 14, {
        font: `700 ${compact ? 9 : 11}px JetBrains Mono, monospace`,
        color: C.violet,
        align: 'center'
      });
    } else if (phase === 1) {
      drawText(ctx, 'ARCHIVED IN RAM', midX, midY - 14, {
        font: `700 ${compact ? 8.5 : 10.5}px JetBrains Mono, monospace`,
        color: C.soft,
        align: 'center'
      });
    } else if (phase === 2) {
      const p = (elapsed - 3.6) / 2.0;
      drawPacket(ctx, rightX - (rightX - (leftX + boxW)) * p, midY, 4.2, C.emerald);
      drawText(ctx, 'RESTORE ← 19.3 ms', midX, midY - 14, {
        font: `700 ${compact ? 9 : 11}px JetBrains Mono, monospace`,
        color: C.emerald,
        align: 'center'
      });
      drawText(ctx, '2.50 ms DMA + 8.5 ms DFlash', midX, midY + 15, {
        font: `500 ${compact ? 8 : 9.5}px JetBrains Mono, monospace`,
        color: C.cyan,
        align: 'center'
      });
    } else {
      drawText(ctx, 'READY · 4.2× FASTER TTFT', midX, midY - 14, {
        font: `700 ${compact ? 9 : 11}px JetBrains Mono, monospace`,
        color: C.cyanBright,
        align: 'center'
      });
    }

    // Bottom TTFT Comparison Bars (0.909 s Cold vs 0.215 s Restored)
    const barTop = topY + boxH + 22;
    const lblW = compact ? 92 : 138;
    const maxBarW = Math.max(60, w - pad * 2 - lblW - 64);

    // Cold bar
    drawText(ctx, 'Cold Re-Prefill', pad, barTop + 9, {
      font: `600 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.soft
    });
    drawBox(ctx, pad + lblW, barTop, maxBarW, 18, { fill: 'rgba(248,113,113,0.14)', r: 5 });
    drawBox(ctx, pad + lblW, barTop, maxBarW, 18, { fill: C.red, r: 5 });
    drawText(ctx, '0.909 s', pad + lblW + maxBarW + 8, barTop + 9, {
      font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.red
    });

    // Restored bar
    const y2 = barTop + 26;
    const restW = maxBarW * (0.215 / 0.909);
    drawText(ctx, 'Archive Restore', pad, y2 + 9, {
      font: `600 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.emerald
    });
    drawBox(ctx, pad + lblW, y2, maxBarW, 18, { fill: 'rgba(52,211,153,0.1)', r: 5 });
    drawBox(ctx, pad + lblW, y2, restW, 18, { fill: C.emerald, r: 5 });
    drawText(ctx, '0.215 s (4.2×)', pad + lblW + restW + 8, y2 + 9, {
      font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
      color: C.emerald
    });
  });

  // =========================================================================
  // 5. SPECULATIVE ENGINE CANVAS & SAMPLING TRAP CIRCUIT BREAKER
  // =========================================================================
  const SPEC_INFO = {
    plain: {
      tau: 'τ = 1.00 (1 tok / weight pass)',
      lift: '172–181 tok/s ceiling',
      exact: 'Baseline target decode',
      desc: '<strong>Plain Decode (batch = 1):</strong> Streams ~3 billion active weights out of GDDR6X for every single token. Memory bandwidth saturates while Ampere Tensor Cores sit mostly idle.'
    },
    dflash: {
      tau: 'Batched linear block verify',
      lift: '176.6 → 238.2 tok/s (FROST3.5)',
      exact: 'Bit-exact greedy (36 pairs / 1,920 tok)',
      desc: '<strong><code>DFlash-2</code> (212 MB drafter):</strong> Predicts a short block of upcoming tokens; the 35B target model verifies all drafted tokens in a <strong>single batched weight read</strong>.'
    },
    pastree: {
      tau: 'τ = 3.43 (vs 3.10 linear)',
      lift: '+10.6% greedy · +39.6% post-23K',
      exact: 'Lossless (exact target probs)',
      desc: '<strong>Training-free <code>PASTree-16</code>:</strong> Expands drafter predictions into a <strong>16-node probability tree</strong> and verifies all 16 branches simultaneously in one target pass.'
    }
  };

  function updateSpecUI() {
    const info = SPEC_INFO[state.specMode];
    document.getElementById('specTau').textContent = info.tau;
    document.getElementById('specLift').textContent = info.lift;
    document.getElementById('specExact').textContent = info.exact;
    document.getElementById('specDesc').innerHTML = info.desc;
  }

  registerCanvas('specCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 440;
    const pad = 14;
    const mode = state.specMode;

    // Top telemetry strip: GDDR6X Read vs Tensor Core Utilization
    const tcUtil = mode === 'plain' ? 0.14 : mode === 'dflash' ? 0.56 : 0.88;
    const barW = (w - pad * 3) / 2;
    drawText(ctx, 'GDDR6X Weight Stream (~3B active)', pad, 15, {
      font: `600 ${compact ? 9 : 10.5}px JetBrains Mono, monospace`,
      color: C.cyan
    });
    drawBox(ctx, pad, 24, barW, 10, { fill: 'rgba(255,255,255,0.06)', r: 4 });
    drawBox(ctx, pad, 24, barW * 0.94, 10, { fill: C.cyan, r: 4 });

    drawText(ctx, `Tensor Core Utilization (${Math.round(tcUtil * 100)}%)`, pad * 2 + barW, 15, {
      font: `600 ${compact ? 9 : 10.5}px JetBrains Mono, monospace`,
      color: tcUtil > 0.5 ? C.emerald : C.amber
    });
    drawBox(ctx, pad * 2 + barW, 24, barW, 10, { fill: 'rgba(255,255,255,0.06)', r: 4 });
    drawBox(ctx, pad * 2 + barW, 24, barW * tcUtil, 10, { fill: tcUtil > 0.5 ? C.emerald : C.amber, r: 4 });

    const cy = h * 0.58;

    if (mode === 'plain') {
      // Single token plodding one-by-one per heavy weight read
      const step = (t * 0.6) % 1;
      drawBox(ctx, pad, 56, w - pad * 2, h - 70, { fill: 'rgba(255,255,255,0.02)', stroke: C.border, r: 10 });
      drawText(ctx, '1 Weight Read (3B params)  →  1 Output Token', w / 2, 78, {
        font: `700 ${compact ? 10 : 12}px JetBrains Mono, monospace`,
        color: C.amber,
        align: 'center'
      });

      const tokCount = 5;
      const spacing = Math.min(72, (w - pad * 4) / tokCount);
      const startX = w / 2 - ((tokCount - 1) * spacing) / 2;
      const activeIdx = Math.floor(t * 1.4) % tokCount;

      for (let i = 0; i < tokCount; i++) {
        const tx = startX + i * spacing;
        const done = i <= activeIdx;
        drawBox(ctx, tx - 22, cy - 18, 44, 36, {
          fill: done ? 'rgba(251, 191, 36, 0.16)' : 'rgba(255,255,255,0.03)',
          stroke: done ? C.amber : C.border,
          r: 8
        });
        drawText(ctx, `t+${i + 1}`, tx, cy, {
          font: '700 11px JetBrains Mono, monospace',
          color: done ? C.amber : C.muted,
          align: 'center'
        });
      }
      drawPacket(ctx, startX + activeIdx * spacing, cy - 34 + step * 14, 3.5, C.cyan);
      drawText(ctx, 'Bandwidth Wall: 172–181 tok/s · Tensor Cores waiting on GDDR6X', w / 2, h - 28, {
        font: `500 ${compact ? 9 : 11}px Inter, sans-serif`,
        color: C.soft,
        align: 'center'
      });
    } else if (mode === 'dflash') {
      // DFlash-2 linear chain: 4 drafted tokens verified in 1 pass (3 accepted, 1 rejected)
      drawBox(ctx, pad, 56, w - pad * 2, h - 70, { fill: 'rgba(56, 189, 248, 0.04)', stroke: 'rgba(56, 189, 248, 0.25)', r: 10 });
      drawText(ctx, 'DFlash-2 Draft Chain → Single Batched 35B Target Verify', w / 2, 78, {
        font: `700 ${compact ? 9.5 : 11.5}px JetBrains Mono, monospace`,
        color: C.cyanBright,
        align: 'center'
      });

      const cycle = (t * 0.55) % 1;
      const verifying = cycle > 0.42;
      const tokens = ['tok₁', 'tok₂', 'tok₃', 'tok₄', 'tok₅'];
      const accepted = [true, true, true, false, false];
      const spacing = Math.min(82, (w - pad * 4) / tokens.length);
      const startX = w / 2 - ((tokens.length - 1) * spacing) / 2;

      for (let i = 0; i < tokens.length; i++) {
        const tx = startX + i * spacing;
        if (i < tokens.length - 1) {
          ctx.strokeStyle = verifying && !accepted[i + 1] ? 'rgba(248,113,113,0.4)' : C.cyan;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tx + 22, cy);
          ctx.lineTo(tx + spacing - 22, cy);
          ctx.stroke();
        }
        let col = C.violet;
        let lbl = 'draft';
        if (verifying) {
          col = accepted[i] ? C.emerald : C.red;
          lbl = accepted[i] ? '✓ OK' : (i === 3 ? '✗ miss' : 'discard');
        }
        drawBox(ctx, tx - 24, cy - 20, 48, 40, {
          fill: verifying ? (accepted[i] ? 'rgba(52,211,153,0.18)' : 'rgba(248,113,113,0.12)') : 'rgba(167,139,250,0.16)',
          stroke: col,
          r: 8
        });
        drawText(ctx, tokens[i], tx, cy - 4, {
          font: '700 10.5px JetBrains Mono, monospace',
          color: C.text,
          align: 'center'
        });
        drawText(ctx, lbl, tx, cy + 11, {
          font: '600 8.5px JetBrains Mono, monospace',
          color: col,
          align: 'center'
        });
      }
      drawText(ctx, '1 Weight Read verifies entire chain · FROST3.5 hits 238.2 tok/s', w / 2, h - 28, {
        font: `500 ${compact ? 9 : 11}px Inter, sans-serif`,
        color: C.emerald,
        align: 'center'
      });
    } else {
      // PASTree-16: 16-node probability tree verified simultaneously in one pass!
      drawBox(ctx, pad, 52, w - pad * 2, h - 64, { fill: 'rgba(167, 139, 250, 0.04)', stroke: 'rgba(167, 139, 250, 0.28)', r: 10 });
      drawText(ctx, 'PASTree-16 · All 16 Branches Verified in 1 Target Pass', w / 2, 70, {
        font: `700 ${compact ? 9.5 : 11.5}px JetBrains Mono, monospace`,
        color: C.violet,
        align: 'center'
      });

      const cycle = (t * 0.5) % 1;
      const verified = cycle > 0.38;

      // Tree layout: 4 depth columns (1 -> 3 -> 6 -> 6 = 16 nodes)
      const levels = [
        [0.5],
        [0.24, 0.5, 0.76],
        [0.14, 0.28, 0.43, 0.57, 0.72, 0.86],
        [0.14, 0.28, 0.43, 0.57, 0.72, 0.86]
      ];
      const parents = [
        [-1],
        [0, 0, 0],
        [0, 0, 1, 1, 2, 2],
        [0, 1, 2, 3, 4, 5]
      ];
      // Winning accepted path alternates slightly each cycle for liveliness
      const alt = Math.floor(t * 0.5) % 2;
      const winPath = alt === 0 ? [0, 1, 2, 2] : [0, 0, 1, 1];

      const treeTop = 90;
      const treeH = h - 130;
      const lx = (col) => pad + 34 + (col / 3) * (w - pad * 2 - 68);
      const ny = (frac) => treeTop + frac * treeH;

      // Draw edges
      for (let d = 1; d < levels.length; d++) {
        levels[d].forEach((frac, i) => {
          const pIdx = parents[d][i];
          const x1 = lx(d - 1), y1 = ny(levels[d - 1][pIdx]);
          const x2 = lx(d), y2 = ny(frac);
          const isWinEdge = verified && winPath[d - 1] === pIdx && winPath[d] === i;
          ctx.strokeStyle = isWinEdge ? C.emerald : 'rgba(167, 139, 250, 0.32)';
          ctx.lineWidth = isWinEdge ? 2.6 : 1.2;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          if (isWinEdge) {
            const pp = ((t * 1.8) % 1);
            drawPacket(ctx, x1 + (x2 - x1) * pp, y1 + (y2 - y1) * pp, 3, C.emerald);
          }
        });
      }

      // Draw 16 nodes
      let nodeId = 1;
      for (let d = 0; d < levels.length; d++) {
        levels[d].forEach((frac, i) => {
          const x = lx(d), y = ny(frac);
          const isWin = verified && winPath[d] === i;
          const r = compact ? 7 : 8.5;
          ctx.fillStyle = isWin ? C.emerald : (verified ? '#172236' : 'rgba(167, 139, 250, 0.25)');
          ctx.strokeStyle = isWin ? '#a7f3d0' : C.violet;
          ctx.lineWidth = isWin ? 2 : 1.2;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          drawText(ctx, String(nodeId++), x, y + 0.5, {
            font: `700 ${compact ? 7.5 : 8.5}px JetBrains Mono, monospace`,
            color: isWin ? '#04121b' : C.text,
            align: 'center'
          });
        });
      }

      drawText(
        ctx,
        verified ? 'Accepted Emerald Branch · τ = 3.43 avg tokens/step!' : 'Expanding 16-node probability tree...',
        w / 2,
        h - 22,
        {
          font: `600 ${compact ? 9 : 10.5}px JetBrains Mono, monospace`,
          color: verified ? C.emerald : C.violet,
          align: 'center'
        }
      );
    }
  });

  // Sampling Trap Circuit Breaker Canvas
  function isTrapTripped() {
    return state.trapTemp > 0 && (state.trapTopP < 1.0 || state.trapTopK > 0 || state.trapMinP > 0);
  }

  function updateTrapUI() {
    document.getElementById('valTemp').textContent = state.trapTemp.toFixed(2);
    document.getElementById('valTopP').textContent = state.trapTopP.toFixed(2);
    document.getElementById('valTopK').textContent = String(state.trapTopK);
    document.getElementById('valMinP').textContent = state.trapMinP.toFixed(2);

    const tripped = isTrapTripped();
    const badge = document.getElementById('trapModeBadge');
    const verdict = document.getElementById('trapVerdict');

    if (tripped) {
      badge.textContent = 'SERIAL FALLBACK (4× CLIFF)';
      badge.className = 'status-badge red';
      verdict.className = 'trap-verdict danger';
      verdict.innerHTML = `<strong class="red">CUDA Graph Broken → Silent <code>serial</code> Mode:</strong> Filtering across a 16-branch tree disables GPU Gumbel-max (<code>τ = 1</code>, no drafting). Throughput collapses from <strong>~167 tok/s → ~41 tok/s</strong> (4× cliff)!`;
    } else {
      badge.textContent = 'GRAPH · GUMBEL-MAX';
      badge.className = 'status-badge emerald';
      verdict.className = 'trap-verdict';
      const label = state.trapTemp === 0 ? 'Greedy (T = 0)' : `Pure Temperature (T = ${state.trapTemp.toFixed(2)}, no filters)`;
      verdict.innerHTML = `<strong class="emerald">CUDA Graph Fast Path Active (${label}):</strong> Fused GPU Gumbel-max runs inside the captured graph. <code>PASTree-16</code> stays 100% active at <strong>~157–167 tok/s</strong>.`;
    }
  }

  registerCanvas('trapCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const tripped = isTrapTripped();
    const pad = 12;

    // Top path: CUDA Graph Gumbel-Max (157-167 tok/s)
    // Bottom path: Serial fallback (~41 tok/s)
    const yTop = 44;
    const yBot = 122;
    const switchX = w * 0.28;
    const endX = w - pad - 118;

    // Input node
    drawBox(ctx, pad, h / 2 - 20, switchX - pad - 14, 40, {
      fill: C.panel,
      stroke: C.cyan,
      r: 8
    });
    drawText(ctx, 'Sampler', pad + (switchX - pad - 14) / 2, h / 2, {
      font: '700 10.5px JetBrains Mono, monospace',
      color: C.cyan,
      align: 'center'
    });

    // Switch arm
    ctx.strokeStyle = tripped ? C.red : C.emerald;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(switchX - 10, h / 2);
    ctx.lineTo(switchX + 34, tripped ? yBot : yTop);
    ctx.stroke();

    // Top rail (CUDA Graph)
    ctx.strokeStyle = tripped ? 'rgba(148,184,232,0.16)' : C.emerald;
    ctx.lineWidth = tripped ? 1.5 : 2.6;
    ctx.beginPath();
    ctx.moveTo(switchX + 34, yTop);
    ctx.lineTo(endX, yTop);
    ctx.stroke();

    // Bottom rail (Serial)
    ctx.strokeStyle = tripped ? C.red : 'rgba(148,184,232,0.14)';
    ctx.lineWidth = tripped ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(switchX + 34, yBot);
    ctx.lineTo(endX, yBot);
    ctx.stroke();

    // Packets on active rail
    if (!tripped) {
      for (let i = 0; i < 4; i++) {
        const p = (t * 1.45 + i * 0.25) % 1;
        drawPacket(ctx, switchX + 34 + (endX - switchX - 34) * p, yTop, 3.5, C.emerald);
      }
    } else {
      const p = (t * 0.35) % 1;
      drawPacket(ctx, switchX + 34 + (endX - switchX - 34) * p, yBot, 3.5, C.red);
    }

    // Top output box
    drawBox(ctx, endX, yTop - 24, 118, 48, {
      fill: tripped ? 'rgba(255,255,255,0.02)' : 'rgba(52, 211, 153, 0.16)',
      stroke: tripped ? C.border : C.emerald,
      r: 8
    });
    drawText(ctx, 'GRAPH (Gumbel)', endX + 59, yTop - 7, {
      font: '700 9.5px JetBrains Mono, monospace',
      color: tripped ? C.muted : C.emerald,
      align: 'center'
    });
    drawText(ctx, '~157–167 tok/s', endX + 59, yTop + 10, {
      font: '700 11px JetBrains Mono, monospace',
      color: tripped ? C.muted : C.text,
      align: 'center'
    });

    // Bottom output box
    drawBox(ctx, endX, yBot - 24, 118, 48, {
      fill: tripped ? 'rgba(248, 113, 113, 0.18)' : 'rgba(255,255,255,0.02)',
      stroke: tripped ? C.red : C.border,
      r: 8
    });
    drawText(ctx, 'SERIAL (τ = 1)', endX + 59, yBot - 7, {
      font: '700 9.5px JetBrains Mono, monospace',
      color: tripped ? C.red : C.muted,
      align: 'center'
    });
    drawText(ctx, '~41 tok/s (-4×)', endX + 59, yBot + 10, {
      font: '700 11px JetBrains Mono, monospace',
      color: tripped ? C.amber : C.muted,
      align: 'center'
    });
  });

  // =========================================================================
  // 6. CONCURRENCY CROSSOVER: LIVE RACE + CROSSOVER SVG
  // =========================================================================
  const CONC_MODES = [
    {
      id: 'p1-off',
      label: 'p1 (PASTree-16, fastpp OFF)',
      short: 'p1 PASTree',
      vram: '5,260 MB',
      fail: false,
      color: '#a78bfa',
      data: {
        4: { wall: 4.62, ttft: 3.59, tput: 166.3, win: true },
        8: { wall: 9.16, ttft: 7.88, tput: 167.7, win: false },
        16: { wall: 18.38, ttft: 16.65, tput: 167.2, win: false }
      },
      slots: 1
    },
    {
      id: 'p8-on',
      label: 'p8 (fast-prefill ON)',
      short: 'p8 fastpp ON',
      vram: '1,328 MB',
      fail: false,
      color: '#34d399',
      data: {
        4: { wall: 5.61, ttft: 1.05, tput: 137.0, win: false },
        8: { wall: 7.08, ttft: 2.09, tput: 216.8, win: true },
        16: { wall: 13.89, ttft: 8.88, tput: 221.1, win: false }
      },
      slots: 8
    },
    {
      id: 'p16-off',
      label: 'p16 (fast-prefill OFF)',
      short: 'p16 fastpp OFF',
      vram: '7,334 MB',
      fail: false,
      color: '#fbbf24',
      data: {
        4: { wall: 6.15, ttft: 1.59, tput: 124.9, win: false },
        8: { wall: 8.17, ttft: 3.18, tput: 188.0, win: false },
        16: { wall: 12.17, ttft: 6.40, tput: 252.5, win: false }
      },
      slots: 16
    },
    {
      id: 'p16-on',
      label: 'p16 (fast-prefill ON) ★',
      short: 'p16 fastpp ON',
      vram: '1,322 MB',
      fail: false,
      color: '#00e5ff',
      data: {
        4: { wall: 5.62, ttft: 1.06, tput: 136.7, win: false },
        8: { wall: 7.10, ttft: 2.11, tput: 216.4, win: false },
        16: { wall: 10.04, ttft: 4.27, tput: 306.1, win: true }
      },
      slots: 16
    },
    {
      id: 'p1-on',
      label: 'p1 (PASTree + fastpp ON) ❌',
      short: 'p1+fastpp FAIL',
      vram: '290 MB FAIL',
      fail: true,
      color: '#f87171',
      data: {
        4: { wall: 4.68, ttft: 3.45, tput: 164.2, win: false },
        8: { wall: 8.65, ttft: 7.29, tput: 177.6, win: false },
        16: { wall: 17.19, ttft: 15.63, tput: 178.7, win: false }
      },
      slots: 1
    }
  ];

  const RACE_HEADLINES = {
    4: 'N = 4 Requests · p1 (PASTree-16) wins in 4.62 s (16 draft tokens beat 4 real users)',
    8: 'N = 8 Requests · Crossover! Paged batching (p8/p16) overtakes p1 (7.08 s vs 9.16 s, TTFT p95 2.09 s vs 7.88 s)',
    16: 'N = 16 Requests · p16 + fast-prefill dominates: 10.04 s wall (1.83×), 4.27 s TTFT p95 (3.9×), 306.1 tok/s'
  };

  function updateConcurrencyHeader() {
    document.getElementById('raceHeadline').textContent = RACE_HEADLINES[state.concN];
  }

  registerCanvas('raceCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 560;
    const N = state.concN;
    const maxWall = Math.max(...CONC_MODES.map(m => m.data[N].wall));

    // Scale simulated seconds smoothly so full race takes ~6.5s of wall time, then holds 1.8s
    const raceRealDur = 6.2;
    const holdDur = 1.8;
    const loopT = (t - state.raceTime) % (raceRealDur + holdDur);
    const simSec = Math.min(maxWall, (loopT / raceRealDur) * maxWall);

    const clockEl = document.getElementById('raceClock');
    if (clockEl) clockEl.textContent = `t = ${simSec.toFixed(2)} s / ${maxWall.toFixed(2)} s`;

    const pad = compact ? 8 : 16;
    const labelW = compact ? 96 : 196;
    const statW = compact ? 74 : 152;
    const trackX = pad + labelW;
    const trackW = Math.max(80, w - pad * 2 - labelW - statW);
    const rowH = (h - 24) / CONC_MODES.length;

    CONC_MODES.forEach((m, idx) => {
      const d = m.data[N];
      const y = 12 + idx * rowH;
      const done = simSec >= d.wall;
      const prog = Math.min(1, simSec / d.wall);

      // Row card highlight
      drawBox(ctx, pad, y + 3, w - pad * 2, rowH - 6, {
        fill: d.win ? 'rgba(0, 229, 255, 0.07)' : m.fail ? 'rgba(248, 113, 113, 0.05)' : 'rgba(255,255,255,0.02)',
        stroke: d.win ? 'rgba(0, 229, 255, 0.35)' : m.fail ? 'rgba(248, 113, 113, 0.28)' : 'rgba(148,184,232,0.1)',
        r: 8
      });

      // Mode Name & VRAM
      drawText(ctx, compact ? m.short : m.label, pad + 9, y + rowH * 0.36, {
        font: `700 ${compact ? 9.5 : 11}px JetBrains Mono, monospace`,
        color: m.fail ? C.red : d.win ? C.cyanBright : C.text
      });
      drawText(ctx, `Free: ${m.vram}`, pad + 9, y + rowH * 0.68, {
        font: `500 ${compact ? 8.5 : 9.5}px JetBrains Mono, monospace`,
        color: m.fail ? C.red : C.muted
      });

      // Track background
      const barY = y + 10;
      const barH = rowH - 20;
      drawBox(ctx, trackX, barY, trackW, barH, { fill: 'rgba(0,0,0,0.42)', r: 6 });

      // Visualize individual requests inside the track!
      // For p1 (slots=1), requests execute sequentially (head-of-line queue!).
      // For p8 / p16, requests execute in waves of `slots` simultaneously.
      const waves = Math.ceil(N / m.slots);
      const activeFillW = (d.wall / maxWall) * trackW * prog;

      // Subtle full finish-line ghost
      const targetX = trackX + (d.wall / maxWall) * trackW;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(targetX, barY);
      ctx.lineTo(targetX, barY + barH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw progress bar with request-slot segmentation
      drawBox(ctx, trackX, barY, Math.max(2, activeFillW), barH, {
        fill: m.color,
        r: 5
      });

      // Draw internal wave dividers to show sequential queuing (p1) vs parallel waves (p8/p16)
      if (waves > 1 && activeFillW > 8) {
        ctx.strokeStyle = 'rgba(7, 11, 18, 0.55)';
        ctx.lineWidth = 1;
        const fullW = (d.wall / maxWall) * trackW;
        for (let k = 1; k < waves; k++) {
          const dx = trackX + (k / waves) * fullW;
          if (dx < trackX + activeFillW) {
            ctx.beginPath();
            ctx.moveTo(dx, barY + 1);
            ctx.lineTo(dx, barY + barH - 1);
            ctx.stroke();
          }
        }
      }

      // Label inside/next to bar: Queued vs Concurrent
      if (!compact && activeFillW > 64) {
        drawText(
          ctx,
          m.slots === 1 ? `1-by-1 queue (${N} waves)` : `${Math.min(N, m.slots)}× parallel`,
          trackX + 8,
          barY + barH / 2,
          {
            font: '700 9.5px JetBrains Mono, monospace',
            color: '#04101a'
          }
        );
      }

      // Right stats column
      const rx = trackX + trackW + 10;
      const curTime = Math.min(simSec, d.wall);
      drawText(ctx, `${curTime.toFixed(2)}s${done && d.win ? ' ★' : ''}`, rx, y + rowH * 0.36, {
        font: `700 ${compact ? 10 : 11.5}px JetBrains Mono, monospace`,
        color: done && d.win ? C.emerald : m.color
      });
      drawText(
        ctx,
        compact ? `${d.tput} t/s` : `${d.tput} tok/s · p95 ${d.ttft}s`,
        rx,
        y + rowH * 0.68,
        {
          font: `500 ${compact ? 8.5 : 9.5}px JetBrains Mono, monospace`,
          color: C.soft
        }
      );
    });
  });

  function renderCrossoverSvg() {
    const svg = document.getElementById('crossoverSvg');
    if (!svg) return;
    const metric = state.curveMetric;
    const W = 560, H = 255;
    const padL = 54, padR = 24, padT = 24, padB = 42;
    const pW = W - padL - padR;
    const pH = H - padT - padB;

    const ns = [4, 8, 16];
    const xMap = { 4: padL + pW * 0.08, 8: padL + pW * 0.48, 16: padL + pW * 0.92 };

    const series = [
      CONC_MODES[0], // p1 PASTree-16
      CONC_MODES[1], // p8 fastpp ON
      CONC_MODES[3]  // p16 fastpp ON
    ];

    const maxY = metric === 'wall' ? 20 : metric === 'tput' ? 330 : 18;
    const sy = v => padT + pH - (v / maxY) * pH;

    // Crossover shaded band between N=4 and N=8
    const crossX1 = xMap[4] + (xMap[8] - xMap[4]) * 0.32;
    const crossX2 = xMap[4] + (xMap[8] - xMap[4]) * 0.78;
    let out = `
      <rect x="${crossX1}" y="${padT}" width="${crossX2 - crossX1}" height="${pH}" fill="rgba(56,189,248,0.08)" />
      <text x="${(crossX1 + crossX2) / 2}" y="${padT + 13}" text-anchor="middle" fill="#38bdf8" font-size="9.5" font-weight="700" font-family="JetBrains Mono, monospace">CROSSOVER</text>
    `;

    // Horizontal grid
    for (let i = 0; i <= 4; i++) {
      const y = padT + (pH * i) / 4;
      const v = Math.round(maxY * (1 - i / 4));
      out += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(148,184,232,0.11)" />`;
      out += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#6f84a3" font-size="10.5" font-family="JetBrains Mono, monospace">${v}</text>`;
    }

    // X labels
    ns.forEach(n => {
      const x = xMap[n];
      const active = n === state.concN;
      out += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="${active ? 'rgba(0,229,255,0.35)' : 'rgba(148,184,232,0.09)'}" />`;
      out += `<text x="${x}" y="${H - padB + 18}" text-anchor="middle" fill="${active ? '#00e5ff' : '#9fb2cc'}" font-size="11.5" font-weight="${active ? '700' : '500'}" font-family="JetBrains Mono, monospace">N = ${n}</text>`;
    });

    // Plot series
    series.forEach(s => {
      const pts = ns.map(n => {
        const val = metric === 'wall' ? s.data[n].wall : metric === 'tput' ? s.data[n].tput : s.data[n].ttft;
        return { n, val, x: xMap[n], y: sy(val) };
      });
      const poly = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      out += `<polyline points="${poly}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`;
      pts.forEach(p => {
        out += `<circle cx="${p.x}" cy="${p.y}" r="${p.n === state.concN ? 5.5 : 4}" fill="${s.color}" stroke="#070b12" stroke-width="1.5" />`;
      });
    });

    // Legend
    const legItems = [
      { label: 'p1 PASTree-16', col: CONC_MODES[0].color, x: padL + 6 },
      { label: 'p8 fastpp ON', col: CONC_MODES[1].color, x: padL + 130 },
      { label: 'p16 fastpp ON', col: CONC_MODES[3].color, x: padL + 245 }
    ];
    legItems.forEach(li => {
      out += `<circle cx="${li.x}" cy="${H - 8}" r="4" fill="${li.col}" />`;
      out += `<text x="${li.x + 8}" y="${H - 4.5}" fill="#9fb2cc" font-size="10" font-family="JetBrains Mono, monospace">${li.label}</text>`;
    });

    svg.innerHTML = out;
  }

  // =========================================================================
  // 7. HOST CPU CORE PARTITIONING CANVAS
  // =========================================================================
  function updateCpuUI() {
    const part = state.cpuMode === 'partitioned';
    const wEl = document.getElementById('cpuWaitVal');
    const wD = document.getElementById('cpuWaitDelta');
    const dEl = document.getElementById('cpuDecVal');
    const dD = document.getElementById('cpuDecDelta');
    const pEl = document.getElementById('cpuPreVal');
    const pD = document.getElementById('cpuPreDelta');

    if (part) {
      wEl.textContent = '1.4 ms';
      wEl.className = 'kpi-val mono emerald';
      wD.textContent = 'down from 2,743 ms';
      dEl.textContent = '263 tok/s';
      dEl.className = 'kpi-val mono cyan';
      dD.textContent = '+81% (from 145)';
      pEl.textContent = '2,930 tok/s';
      pEl.className = 'kpi-val mono violet';
      pD.textContent = '+92% (from 1,524)';
    } else {
      wEl.textContent = '2,743 ms';
      wEl.className = 'kpi-val mono red';
      wD.textContent = 'severe lock/cache stall';
      dEl.textContent = '145 tok/s';
      dEl.className = 'kpi-val mono amber';
      dD.textContent = 'contended decode';
      pEl.textContent = '1,524 tok/s';
      pEl.className = 'kpi-val mono amber';
      pD.textContent = 'contended prefill';
    }
  }

  registerCanvas('cpuCanvas', (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const compact = w < 440;
    const part = state.cpuMode === 'partitioned';
    const pad = 12;

    // Draw 16 CPU cores (2 rows of 8)
    const cols = 8, rows = 2;
    const gap = compact ? 5 : 8;
    const topY = 44;
    const gridH = h - topY - 46;
    const cellW = (w - pad * 2 - gap * (cols - 1)) / cols;
    const cellH = (gridH - gap) / rows;

    drawText(
      ctx,
      part ? 'ISOLATED CPUSET BANKS: Service A [Cores 0..7] | Service B [Cores 8..15]' : 'UNPARTITIONED HOST: Service A & B Colliding on Shared Cores & L3 Cache',
      pad,
      18,
      {
        font: `700 ${compact ? 9 : 11}px JetBrains Mono, monospace`,
        color: part ? C.emerald : C.red
      }
    );

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const coreId = r * cols + c;
        const x = pad + c * (cellW + gap);
        const y = topY + r * (cellH + gap);

        if (part) {
          const isA = r === 0;
          const col = isA ? C.cyan : C.violet;
          const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 + coreId * 0.6);
          drawBox(ctx, x, y, cellW, cellH, {
            fill: isA ? `rgba(56, 189, 248, ${0.12 + pulse * 0.12})` : `rgba(167, 139, 250, ${0.12 + pulse * 0.12})`,
            stroke: col,
            r: 7
          });
          drawText(ctx, `C${coreId}`, x + cellW / 2, y + 14, {
            font: `700 ${compact ? 9 : 10}px JetBrains Mono, monospace`,
            color: C.text,
            align: 'center'
          });
          drawText(ctx, isA ? 'Svc A' : 'Svc B', x + cellW / 2, y + cellH - 13, {
            font: `600 ${compact ? 8 : 9.5}px JetBrains Mono, monospace`,
            color: col,
            align: 'center'
          });
        } else {
          // Contended: flashing collisions between Service A & B on random cores!
          const colliding = ((Math.floor(t * 2.5 + coreId * 1.7)) % 3) !== 0;
          drawBox(ctx, x, y, cellW, cellH, {
            fill: colliding ? 'rgba(248, 113, 113, 0.22)' : 'rgba(251, 191, 36, 0.12)',
            stroke: colliding ? C.red : C.amber,
            r: 7
          });
          drawText(ctx, `C${coreId}`, x + cellW / 2, y + 14, {
            font: `700 ${compact ? 9 : 10}px JetBrains Mono, monospace`,
            color: C.text,
            align: 'center'
          });
          drawText(ctx, colliding ? 'A⚡B' : 'wait', x + cellW / 2, y + cellH - 13, {
            font: `700 ${compact ? 8 : 9.5}px JetBrains Mono, monospace`,
            color: colliding ? C.red : C.amber,
            align: 'center'
          });
        }
      }
    }

    // Bottom status bar
    drawText(
      ctx,
      part
        ? 'Tokenization, RAM N-gram lookups, CPU vision & HTTP run interference-free (1.4 ms wait)'
        : 'Thread pools fight for same cores & caches → 2,743 ms scheduling stalls!',
      w / 2,
      h - 18,
      {
        font: `600 ${compact ? 9 : 10.5}px Inter, sans-serif`,
        color: part ? C.emerald : C.amber,
        align: 'center'
      }
    );
  });

  // =========================================================================
  // Event Bindings & UI Controls
  // =========================================================================
  // Global Motion Toggle
  const motionBtn = document.getElementById('globalMotionToggle');
  if (motionBtn) {
    motionBtn.addEventListener('click', () => {
      state.paused = !state.paused;
      motionBtn.setAttribute('aria-pressed', String(state.paused));
      document.getElementById('motionDot').classList.toggle('paused', state.paused);
      document.getElementById('motionLabel').textContent = state.paused ? 'Paused' : 'Live';
    });
  }

  // Chapter 1: Silicon mode & speed & prefill reuse
  document.querySelectorAll('[data-silicon-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.siliconMode = btn.dataset.siliconMode;
      document.querySelectorAll('[data-silicon-mode]').forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  const reuseToggle = document.getElementById('prefillReuseToggle');
  if (reuseToggle) {
    reuseToggle.addEventListener('change', () => {
      state.prefillReuse = reuseToggle.checked;
    });
  }

  const speedBtn = document.getElementById('siliconSpeedBtn');
  if (speedBtn) {
    const speeds = [0.5, 1, 1.5];
    speedBtn.addEventListener('click', () => {
      const next = speeds[(speeds.indexOf(state.siliconSpeed) + 1) % speeds.length];
      state.siliconSpeed = next;
      speedBtn.textContent = `Speed: ${next}×`;
    });
  }

  // Chapter 2: FROST format, sign bit, byte segments, asymmetry
  document.querySelectorAll('[data-frost-type]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.frostType = btn.dataset.frostType;
      document.querySelectorAll('[data-frost-type]').forEach(b => b.classList.toggle('active', b === btn));
      updateFrostUI();
    });
  });

  const flipSignBtn = document.getElementById('flipSignBitBtn');
  if (flipSignBtn) {
    flipSignBtn.addEventListener('click', () => {
      state.signBit = state.signBit === 0 ? 1 : 0;
      updateFrostUI();
    });
  }

  document.querySelectorAll('.byte-seg').forEach(seg => {
    seg.addEventListener('click', () => {
      state.selectedSeg = seg.dataset.seg;
      updateFrostUI();
    });
  });

  document.querySelectorAll('[data-asym-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.asymMode = btn.dataset.asymMode;
      document.querySelectorAll('[data-asym-mode]').forEach(b => b.classList.toggle('active', b === btn));
      const cap = document.getElementById('asymCaption');
      if (state.asymMode === 'asym') {
        cap.innerHTML = '<strong>FROST3.5</strong> packs <code>gate</code> and <code>up</code> in <code>FROST3</code> (3.75 bpw) — their small quantization error stays contained inside the expert\'s nonlinear activation — and allocates <code>FROST4</code> (4.625 bpw, +0.875 bpw) exclusively to the <strong><code>down</code> projection</strong>, shielding the residual stream at only ~0.29 bpw average cost.';
      } else {
        cap.innerHTML = '<strong>Uniform FROST3 (3.75 bpw):</strong> Quantizing the <code>down</code> projection at 3.75 bpw injects noise directly into the shared residual stream, where errors accumulate and propagate into every downstream transformer layer.';
      }
    });
  });

  // Chapter 3: Fidelity split, metric, replay flip
  document.querySelectorAll('[data-fid-split]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.fidSplit = btn.dataset.fidSplit;
      document.querySelectorAll('[data-fid-split]').forEach(b => b.classList.toggle('active', b === btn));
      renderFidelity();
    });
  });

  document.querySelectorAll('[data-fid-metric]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.fidMetric = btn.dataset.fidMetric;
      document.querySelectorAll('[data-fid-metric]').forEach(b => b.classList.toggle('active', b === btn));
      renderFidelity();
    });
  });

  const replayFlipBtn = document.getElementById('replayFlipBtn');
  if (replayFlipBtn) {
    replayFlipBtn.addEventListener('click', () => {
      state.softmaxT = state.time;
    });
  }

  // Chapter 4: VRAM Profile & Archive Simulator
  document.querySelectorAll('[data-vram-profile]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.vramProfile = btn.dataset.vramProfile;
      document.querySelectorAll('[data-vram-profile]').forEach(b => b.classList.toggle('active', b === btn));
      renderVramProfile();
    });
  });

  const archiveBtn = document.getElementById('runArchiveSimBtn');
  if (archiveBtn) {
    archiveBtn.addEventListener('click', () => {
      state.archiveSimTime = state.time;
    });
  }

  // Chapter 5: Speculative Mode & Sampling Trap controls
  document.querySelectorAll('[data-spec-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.specMode = btn.dataset.specMode;
      document.querySelectorAll('[data-spec-mode]').forEach(b => b.classList.toggle('active', b === btn));
      updateSpecUI();
    });
  });

  const trapPresets = {
    greedy: { temp: 0, topP: 1.0, topK: 0, minP: 0 },
    pure: { temp: 0.2, topP: 1.0, topK: 0, minP: 0 },
    topp: { temp: 0.7, topP: 0.95, topK: 0, minP: 0 },
    topk: { temp: 0.7, topP: 1.0, topK: 40, minP: 0 }
  };

  function syncSlidersFromState() {
    document.getElementById('ctrlTemp').value = String(state.trapTemp);
    document.getElementById('ctrlTopP').value = String(state.trapTopP);
    document.getElementById('ctrlTopK').value = String(state.trapTopK);
    document.getElementById('ctrlMinP').value = String(state.trapMinP);
    updateTrapUI();
  }

  document.querySelectorAll('[data-trap-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = trapPresets[btn.dataset.trapPreset];
      state.trapTemp = p.temp;
      state.trapTopP = p.topP;
      state.trapTopK = p.topK;
      state.trapMinP = p.minP;
      document.querySelectorAll('[data-trap-preset]').forEach(b => b.classList.toggle('active', b === btn));
      syncSlidersFromState();
    });
  });

  ['ctrlTemp', 'ctrlTopP', 'ctrlTopK', 'ctrlMinP'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      state.trapTemp = parseFloat(document.getElementById('ctrlTemp').value);
      state.trapTopP = parseFloat(document.getElementById('ctrlTopP').value);
      state.trapTopK = parseInt(document.getElementById('ctrlTopK').value, 10);
      state.trapMinP = parseFloat(document.getElementById('ctrlMinP').value);
      document.querySelectorAll('[data-trap-preset]').forEach(b => b.classList.remove('active'));
      updateTrapUI();
    });
  });

  // Chapter 6: Concurrency N, Race Replay, Crossover Metric
  document.querySelectorAll('[data-conc-n]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.concN = parseInt(btn.dataset.concN, 10);
      state.raceTime = state.time;
      document.querySelectorAll('[data-conc-n]').forEach(b => b.classList.toggle('active', b === btn));
      updateConcurrencyHeader();
      renderCrossoverSvg();
    });
  });

  const replayRaceBtn = document.getElementById('replayRaceBtn');
  if (replayRaceBtn) {
    replayRaceBtn.addEventListener('click', () => {
      state.raceTime = state.time;
    });
  }

  document.querySelectorAll('[data-curve-metric]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.curveMetric = btn.dataset.curveMetric;
      document.querySelectorAll('[data-curve-metric]').forEach(b => b.classList.toggle('active', b === btn));
      renderCrossoverSvg();
    });
  });

  // Chapter 7: CPU Mode
  document.querySelectorAll('[data-cpu-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.cpuMode = btn.dataset.cpuMode;
      document.querySelectorAll('[data-cpu-mode]').forEach(b => b.classList.toggle('active', b === btn));
      updateCpuUI();
    });
  });

  // =========================================================================
  // Scroll Progress, Reveal & Active Nav Pill Tracking
  // =========================================================================
  const sections = Array.from(document.querySelectorAll('section[id]'));
  const navPills = Array.from(document.querySelectorAll('.nav-pill'));
  const progressBar = document.getElementById('scrollProgress');

  function onScroll() {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
    if (progressBar) progressBar.style.width = `${pct.toFixed(1)}%`;

    let current = sections[0]?.id;
    const offset = window.scrollY + 130;
    for (const sec of sections) {
      if (sec.offsetTop <= offset) current = sec.id;
    }
    navPills.forEach(p => p.classList.toggle('active', p.dataset.section === current));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if ('IntersectionObserver' in window) {
    const revealObs = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('revealed');
          revealObs.unobserve(e.target);
        }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll('[data-reveal]').forEach(el => revealObs.observe(el));

    // Pause off-screen canvases for buttery performance
    const visObs = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        const entry = canvasRegistry.find(c => c.el === e.target);
        if (entry) entry.visible = e.isIntersecting;
      });
    }, { rootMargin: '140px' });
    canvasRegistry.forEach(c => visObs.observe(c.el));
  } else {
    document.querySelectorAll('[data-reveal]').forEach(el => el.classList.add('revealed'));
  }

  // Initial UI render
  updateFrostUI();
  renderFidelity();
  renderVramProfile();
  updateSpecUI();
  updateTrapUI();
  updateConcurrencyHeader();
  renderCrossoverSvg();
  updateCpuUI();

  // Main Animation Loop
  let lastTs = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    if (!state.paused && !state.reducedMotion) {
      state.time += dt;
    }
    for (const entry of canvasRegistry) {
      if (entry.visible && entry.w > 10 && entry.h > 10) {
        entry.draw(entry.ctx, entry.w, entry.h, state.time);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
