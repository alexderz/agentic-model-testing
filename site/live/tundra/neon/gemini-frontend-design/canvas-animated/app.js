(function () {
  "use strict";

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduceMotion = reducedMotionQuery.matches;
  if (reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener("change", (e) => {
      reduceMotion = e.matches;
    });
  }

  /* Shared Arctic Schematic Color Tokens for Canvas */
  const C = {
    bg: "#0c1724",
    panel: "#132336",
    panelHi: "#1a2f47",
    line: "rgba(186, 214, 244, 0.16)",
    lineStrong: "rgba(186, 214, 244, 0.34)",
    text: "#eef5fc",
    muted: "#95adc7",
    cobalt: "#4da3ff",
    ice: "#38bdf8",
    ok: "#34d399",
    warn: "#fbbf24",
    err: "#f87171",
    violet: "#a78bfa",
  };

  /* Utility: High-DPI canvas sizing */
  const canvasRegistry = [];
  function registerCanvas(id, drawFn, onPointer) {
    const el = document.getElementById(id);
    if (!el) return null;
    const ctx = el.getContext("2d");
    const entry = { el, ctx, w: 0, h: 0, dpr: 1, drawFn, hover: { x: -1, y: -1, active: false } };

    function resize() {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      entry.w = w;
      entry.h = h;
      entry.dpr = dpr;
    }

    resize();
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(resize);
      ro.observe(el);
    } else {
      window.addEventListener("resize", resize);
    }

    if (onPointer) {
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        entry.hover.x = e.clientX - r.left;
        entry.hover.y = e.clientY - r.top;
        entry.hover.active = true;
        onPointer("move", entry.hover.x, entry.hover.y, entry);
      });
      el.addEventListener("mouseleave", () => {
        entry.hover.active = false;
        onPointer("leave", -1, -1, entry);
      });
      el.addEventListener("click", (e) => {
        const r = el.getBoundingClientRect();
        onPointer("click", e.clientX - r.left, e.clientY - r.top, entry);
      });
    }

    canvasRegistry.push(entry);
    return entry;
  }

  /* Drawing Helpers */
  function rrect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.max(0, w / 2), Math.max(0, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawGrid(ctx, w, h, step) {
    ctx.save();
    ctx.strokeStyle = "rgba(148, 184, 224, 0.05)";
    ctx.lineWidth = 1;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width || 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = 7;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - len * Math.cos(ang - 0.45), y2 - len * Math.sin(ang - 0.45));
    ctx.lineTo(x2 - len * Math.cos(ang + 0.45), y2 - len * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPacket(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function fontSpec(size, weight, display) {
    const fam = display
      ? '"Space Grotesk", system-ui, sans-serif'
      : '"IBM Plex Sans", system-ui, sans-serif';
    return `${weight || 500} ${size}px ${fam}`;
  }

  function fitText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 2 && ctx.measureText(s + "...").width > maxW) {
      s = s.slice(0, -1);
    }
    return s.trimEnd() + "...";
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function bindSegmented(selector, attr, onChange) {
    const btns = Array.from(document.querySelectorAll(selector));
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        btns.forEach((b) => {
          b.classList.remove("is-active");
          b.setAttribute("aria-checked", "false");
        });
        btn.classList.add("is-active");
        btn.setAttribute("aria-checked", "true");
        onChange(btn.getAttribute(attr));
      });
    });
  }

  /* =========================================================
     Header scroll state + Active nav highlight
     ========================================================= */
  const siteHeader = document.getElementById("siteHeader");
  const navLinks = Array.from(document.querySelectorAll(".site-nav a"));
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  function updateScrollState() {
    if (siteHeader) {
      siteHeader.classList.toggle("is-scrolled", window.scrollY > 24);
    }
    const y = window.scrollY + 140;
    let currentId = "";
    for (const sec of sections) {
      if (sec.offsetTop <= y) currentId = sec.id;
    }
    navLinks.forEach((a) => {
      a.classList.toggle("is-active", a.getAttribute("href") === `#${currentId}`);
    });
  }
  window.addEventListener("scroll", updateScrollState, { passive: true });
  updateScrollState();

  /* =========================================================
     0. HERO CANVAS: 4-Stage Ampere Signal Flow
     ========================================================= */
  const heroState = { focus: "all" };
  const heroReadout = document.getElementById("heroReadout");
  const heroReadouts = {
    all: "Qwen4-35B-A3B (10,240 experts, ~3B active) · 262,144-token context · RTX 3090 sm_86",
    cores: "82 SMs · K32 INT8 Tensor Cores · <= 64 regs/thread · 0 local-memory spills",
    vram: "24,122 MB usable GDDR6X · 512 MB safety floor · 10.73 GB N-gram in RAM · 0 B SSD spill",
    spec: "DFlash-2 lifts decode to 238.2 tok/s · PASTree-16 hits tau = 3.43 · Paged p16 hits 306.1 tok/s",
  };
  bindSegmented("[data-hero-focus]", "data-hero-focus", (val) => {
    heroState.focus = val;
    if (heroReadout) heroReadout.textContent = heroReadouts[val] || heroReadouts.all;
  });

  registerCanvas("heroCanvas", (ctx, w, h, t) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 36);

    const compact = w < 680;
    const pad = compact ? 12 : 28;
    const nodes = [
      {
        key: "vram",
        title: compact ? "24 GB VRAM" : "24 GB GDDR6X + RAM",
        sub: compact ? "10,240 experts" : "10,240 FROST experts on GPU",
        stat: compact ? "936 GB/s · 0 SSD" : "936 GB/s · 0 B SSD",
        color: C.ice,
      },
      {
        key: "cores",
        title: compact ? "FROST LUT" : "Shared Mem Codebooks",
        sub: compact ? "128-wt dual bank" : "128-wt dual-bank decode",
        stat: "<= 64 regs · 0 spills",
        color: C.cobalt,
      },
      {
        key: "cores",
        title: compact ? "82 SMs · INT8" : "82 SMs · INT8 K32",
        sub: compact ? "Native Tensor Core" : "Native Ampere Tensor Cores",
        stat: "2× prefill reuse",
        color: C.ok,
      },
      {
        key: "spec",
        title: compact ? "Tree & Batch" : "Speculation / Batching",
        sub: compact ? "DFlash-2 / p16" : "DFlash-2 / PASTree-16 / p16",
        stat: "220 to 306 tok/s",
        color: C.warn,
      },
    ];

    const boxes = [];
    if (!compact) {
      const gap = 26;
      const bw = (w - pad * 2 - gap * 3) / 4;
      const bh = Math.min(180, h - 104);
      const by = (h - bh) / 2 - 8;
      for (let i = 0; i < 4; i++) {
        boxes.push({ x: pad + i * (bw + gap), y: by, w: bw, h: bh, ...nodes[i] });
      }
    } else {
      const gapX = 12;
      const gapY = 16;
      const bw = (w - pad * 2 - gapX) / 2;
      const bh = (h - pad * 2 - gapY) / 2;
      for (let i = 0; i < 4; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        boxes.push({
          x: pad + col * (bw + gapX),
          y: pad + row * (bh + gapY),
          w: bw,
          h: bh,
          ...nodes[i],
        });
      }
    }

    // Connecting lines & moving data packets
    for (let i = 0; i < 3; i++) {
      const a = boxes[i];
      const b = boxes[i + 1];
      let x1, y1, x2, y2;
      if (!compact) {
        x1 = a.x + a.w;
        y1 = a.y + a.h * 0.5;
        x2 = b.x;
        y2 = b.y + b.h * 0.5;
      } else if (i === 1) {
        x1 = a.x + a.w * 0.5;
        y1 = a.y + a.h;
        x2 = b.x + b.w * 0.5;
        y2 = b.y;
      } else {
        x1 = a.x + a.w;
        y1 = a.y + a.h * 0.5;
        x2 = b.x;
        y2 = b.y + b.h * 0.5;
      }
      drawArrow(ctx, x1 + 1, y1, x2 - 2, y2, C.lineStrong, 1.6);
      for (let p = 0; p < 3; p++) {
        const prog = ((t * 0.55 + p / 3 + i * 0.17) % 1 + 1) % 1;
        const px = lerp(x1 + 3, x2 - 4, prog);
        const py = lerp(y1, y2, prog);
        drawPacket(ctx, px, py, 3.2, b.color);
      }
    }

    // Draw stage cards
    boxes.forEach((box, idx) => {
      const lit = heroState.focus === "all" || heroState.focus === box.key;
      ctx.save();
      ctx.globalAlpha = lit ? 1 : 0.34;
      rrect(ctx, box.x, box.y, box.w, box.h, 8);
      ctx.fillStyle = lit ? C.panel : "#0f1c2b";
      ctx.fill();
      ctx.strokeStyle = lit ? box.color : C.line;
      ctx.lineWidth = lit ? 1.6 : 1;
      ctx.stroke();

      rrect(ctx, box.x + 1, box.y + 1, box.w - 2, 4, 2);
      ctx.fillStyle = box.color;
      ctx.fill();

      const gx = box.x + 10;
      const gy = box.y + (compact ? box.h - 30 : box.h - 46);
      const gw = box.w - 20;
      const gh = compact ? 18 : 26;

      if (idx === 0) {
        const segs = compact ? 8 : 12;
        const sw = (gw - (segs - 1) * 2) / segs;
        for (let s = 0; s < segs; s++) {
          const active = Math.floor(t * 6 + s * 1.3) % 5 === 0;
          ctx.fillStyle = active ? C.ice : "rgba(56, 189, 248, 0.22)";
          ctx.fillRect(gx + s * (sw + 2), gy + 3, sw, gh - 6);
        }
      } else if (idx === 1) {
        const cols = compact ? 6 : 8;
        const cw = (gw - (cols - 1) * 3) / cols;
        const pick = Math.floor(t * 4) % cols;
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = c === pick || c === (pick + 3) % cols ? C.cobalt : "rgba(77, 163, 255, 0.2)";
          ctx.fillRect(gx + c * (cw + 3), gy + 3, cw, gh - 6);
        }
      } else if (idx === 2) {
        const cols = compact ? 8 : 10;
        const rows = 2;
        const cw = (gw - (cols - 1) * 2) / cols;
        const ch = (gh - 4) / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const wave = Math.sin(t * 5 - c * 0.55 - r * 0.9);
            ctx.fillStyle = wave > 0.2 ? C.ok : "rgba(52, 211, 153, 0.22)";
            ctx.fillRect(gx + c * (cw + 2), gy + r * (ch + 2), cw, ch);
          }
        }
      } else {
        const count = compact ? 7 : 9;
        const bw2 = (gw - (count - 1) * 3) / count;
        for (let k = 0; k < count; k++) {
          const phase = ((t * 2.2 - k * 0.14) % 1 + 1) % 1;
          const hbar = Math.max(4, (gh - 4) * (0.35 + 0.65 * Math.sin(phase * Math.PI)));
          ctx.fillStyle = C.warn;
          ctx.fillRect(gx + k * (bw2 + 3), gy + gh - hbar, bw2, hbar);
        }
      }

      const maxTW = box.w - 20;
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 14, 700, true);
      ctx.fillText(fitText(ctx, box.title, maxTW), box.x + 10, box.y + (compact ? 25 : 32));

      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(compact ? 11 : 12, 400, false);
      ctx.fillText(fitText(ctx, box.sub, maxTW), box.x + 10, box.y + (compact ? 42 : 52));

      ctx.fillStyle = box.color;
      ctx.font = fontSpec(compact ? 11 : 12, 600, false);
      ctx.fillText(fitText(ctx, box.stat, maxTW), box.x + 10, box.y + (compact ? 60 : 74));
      ctx.restore();
    });

    if (!compact) {
      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(12, 500, false);
      ctx.fillText(
        "Coupled physical loop: GDDR6X bandwidth -> SM86 register file -> 24 GB VRAM + pinned RAM -> concurrent throughput",
        pad,
        h - 18
      );
    }
  });

  /* =========================================================
     1. SILICON MISMATCH CANVAS: Traditional GGUF vs FROST
     ========================================================= */
  const siliconState = { mode: "compare", prefillReuse: true, paused: false, frozenT: 0 };
  const siliconCaption = document.getElementById("siliconCaption");
  const siliconCaptions = {
    compare:
      "Tundra v0.3.0 decodes compact codebook tables in on-chip shared memory, feeds K32 INT8 Tensor Cores directly, and stays at or below 64 registers per thread with zero local-memory spills.",
    gguf:
      "Traditional 4-bit GGUF unpacks every weight into FP16 registers, crossing the 64 regs/thread ceiling, spilling to local memory, and leaving INT8 Tensor Cores unused.",
    frost:
      "FROST stays at <= 64 regs/thread with zero spills, runs native K32 INT8 Tensor Cores, and reuses each decoded weight tile twice across 16-row prefill tiles.",
  };

  bindSegmented("[data-silicon-mode]", "data-silicon-mode", (val) => {
    siliconState.mode = val;
    if (siliconCaption) siliconCaption.textContent = siliconCaptions[val];
  });

  const prefillToggle = document.getElementById("siliconPrefillToggle");
  if (prefillToggle) {
    prefillToggle.addEventListener("change", () => {
      siliconState.prefillReuse = prefillToggle.checked;
    });
  }

  const siliconPlayBtn = document.getElementById("siliconPlayBtn");
  if (siliconPlayBtn) {
    siliconPlayBtn.addEventListener("click", () => {
      siliconState.paused = !siliconState.paused;
      siliconPlayBtn.textContent = siliconState.paused ? "Resume" : "Pause";
      siliconPlayBtn.setAttribute("aria-pressed", String(siliconState.paused));
    });
  }

  registerCanvas("siliconCanvas", (ctx, w, h, globalT) => {
    if (!siliconState.paused) siliconState.frozenT = globalT;
    const t = siliconState.frozenT;

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 32);

    const compact = w < 620;
    const pad = compact ? 10 : 24;
    const showGGUF = siliconState.mode === "compare" || siliconState.mode === "gguf";
    const showFROST = siliconState.mode === "compare" || siliconState.mode === "frost";
    const both = showGGUF && showFROST;

    const laneGap = 14;
    const laneH = both ? (h - pad * 2 - laneGap) / 2 : h - pad * 2;

    function drawLane(y, isFrost) {
      rrect(ctx, pad, y, w - pad * 2, laneH, 8);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = isFrost ? "rgba(52, 211, 153, 0.4)" : "rgba(248, 113, 113, 0.35)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const innerX = pad + (compact ? 10 : 14);
      const innerW = w - pad * 2 - (compact ? 20 : 28);

      ctx.fillStyle = isFrost ? C.ok : C.err;
      ctx.font = fontSpec(compact ? 12 : 15, 700, true);
      ctx.fillText(
        isFrost
          ? compact ? "Tundra FROST (SM86 INT8)" : "Tundra FROST (sm_86 native INT8 path)"
          : compact ? "Traditional GGUF (FP16 detour)" : "Traditional 4-bit GGUF (FP16 register detour)",
        innerX,
        y + 22
      );

      if (!compact) {
        ctx.textAlign = "right";
        ctx.fillStyle = isFrost ? C.ok : C.warn;
        ctx.font = fontSpec(12, 600, false);
        ctx.fillText(
          isFrost ? "<= 64 regs/thread · 0 spills" : "> 64 regs/thread · register spills",
          innerX + innerW,
          y + 22
        );
        ctx.textAlign = "left";
      } else {
        ctx.fillStyle = isFrost ? C.ok : C.warn;
        ctx.font = fontSpec(11, 600, false);
        ctx.fillText(
          isFrost ? "<= 64 regs/thread · 0 spills" : "> 64 regs/thread · spills to local mem",
          innerX,
          y + 38
        );
      }

      const stageY = y + (compact ? 48 : 38);
      const stageH = laneH - (compact ? 84 : 76);
      const stages = isFrost
        ? [
            { t: "GDDR6X", s: compact ? "FROST" : "Packed FROST", c: C.ice },
            { t: compact ? "Shared" : "Shared Mem", s: compact ? "LUT" : "Codebook LUT", c: C.cobalt },
            { t: compact ? "INT8 TC" : "K32 INT8 TC", s: compact ? "K32" : "Native matmul", c: C.ok },
            { t: compact ? "2× Tile" : "Prefill Tile", s: siliconState.prefillReuse ? (compact ? "16-row" : "16-row 2× reuse") : "Active warps", c: C.ok },
          ]
        : [
            { t: "GDDR6X", s: compact ? "4-bit" : "Packed 4-bit", c: C.ice },
            { t: compact ? "Unpack" : "FP16 Unpack", s: compact ? "Bloat" : "Register bloat", c: C.warn },
            { t: compact ? "FP16" : "FP16 Math", s: compact ? "TC idle" : "INT8 TC idle", c: C.err },
            { t: compact ? "Spill" : "Local Spill", s: compact ? "Slow" : "Occupancy drop", c: C.err },
          ];

      const gap = compact ? 8 : 20;
      const stageW = (innerW - gap * 3) / 4;

      for (let i = 0; i < 4; i++) {
        const sx = innerX + i * (stageW + gap);
        rrect(ctx, sx, stageY, stageW, stageH, 6);
        ctx.fillStyle = "#101e2e";
        ctx.fill();
        ctx.strokeStyle = stages[i].c;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        const maxTW = stageW - 10;
        ctx.fillStyle = C.text;
        ctx.font = fontSpec(compact ? 10 : 13, 600, true);
        ctx.fillText(fitText(ctx, stages[i].t, maxTW), sx + 6, stageY + 18);
        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(compact ? 9 : 12, 400, false);
        ctx.fillText(fitText(ctx, stages[i].s, maxTW), sx + 6, stageY + 32);

        const vy = stageY + 40;
        const vh = Math.max(16, stageH - 48);
        if (i === 0) {
          const n = 4;
          for (let k = 0; k < n; k++) {
            const p = ((t * (isFrost ? 1.1 : 0.65) + k / n) % 1 + 1) % 1;
            const bx = sx + 6 + p * Math.max(4, stageW - 18);
            ctx.fillStyle = C.ice;
            ctx.fillRect(bx, vy + vh * 0.3, 7, Math.min(12, vh * 0.45));
          }
        } else if (i === 1) {
          if (!isFrost) {
            const bars = compact ? 4 : 6;
            const bw = (stageW - 12 - (bars - 1) * 2) / bars;
            for (let b = 0; b < bars; b++) {
              const fill = 0.72 + 0.25 * Math.sin(t * 4 + b);
              const bh = vh * fill;
              ctx.fillStyle = fill > 0.85 ? C.err : C.warn;
              ctx.fillRect(sx + 6 + b * (bw + 2), vy + vh - bh, bw, bh);
            }
          } else {
            const cols = compact ? 4 : 6;
            const cw = (stageW - 12 - (cols - 1) * 2) / cols;
            const hit = Math.floor(t * 5) % cols;
            for (let c = 0; c < cols; c++) {
              ctx.fillStyle = c === hit ? C.cobalt : "rgba(77, 163, 255, 0.25)";
              ctx.fillRect(sx + 6 + c * (cw + 2), vy + 3, cw, vh - 6);
            }
          }
        } else if (i === 2) {
          const cols = compact ? 3 : 4;
          const rows = 2;
          const cw = (stageW - 12 - (cols - 1) * 2) / cols;
          const ch = (vh - 4) / rows;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (isFrost) {
                const on = Math.sin(t * 7 - c * 0.8 - r) > -0.2;
                ctx.fillStyle = on ? C.ok : "rgba(52, 211, 153, 0.25)";
              } else {
                const on = r === 0 && Math.floor(t * 2) % cols === c;
                ctx.fillStyle = on ? C.warn : "rgba(149, 173, 199, 0.14)";
              }
              ctx.fillRect(sx + 6 + c * (cw + 2), vy + r * (ch + 3), cw, ch);
            }
          }
        } else {
          if (isFrost && siliconState.prefillReuse) {
            const p = (t * 0.9) % 1;
            const rowHalf = p < 0.5 ? 0 : 1;
            ctx.fillStyle = rowHalf === 0 ? C.ok : "rgba(52, 211, 153, 0.28)";
            ctx.fillRect(sx + 6, vy + 2, stageW - 12, vh * 0.4);
            ctx.fillStyle = rowHalf === 1 ? C.ice : "rgba(56, 189, 248, 0.28)";
            ctx.fillRect(sx + 6, vy + vh * 0.52, stageW - 12, vh * 0.4);
          } else if (isFrost) {
            ctx.fillStyle = C.ok;
            ctx.fillRect(sx + 6, vy + vh * 0.25, (stageW - 12) * 0.92, vh * 0.5);
          } else {
            for (let s = 0; s < 3; s++) {
              const sp = ((t * 0.8 + s * 0.33) % 1 + 1) % 1;
              drawPacket(ctx, sx + 10 + s * Math.max(8, (stageW - 20) / 2), vy + sp * (vh - 4), 3, C.err);
            }
          }
        }

        if (i < 3 && !compact) {
          const ax1 = sx + stageW;
          const ax2 = sx + stageW + gap;
          const ay = stageY + stageH * 0.5;
          drawArrow(ctx, ax1 + 1, ay, ax2 - 2, ay, stages[i + 1].c, 1.4);
          const prog = ((t * (isFrost ? 1.1 : 0.45) + i * 0.25) % 1 + 1) % 1;
          drawPacket(ctx, lerp(ax1 + 2, ax2 - 4, prog), ay, 3.2, stages[i + 1].c);
        }
      }

      const barY = y + laneH - 24;
      const labelW = compact ? 76 : 155;
      const barX = innerX + labelW;
      const barW = innerW - labelW;
      const barH = 12;

      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(11, 500, false);
      ctx.fillText(compact ? "Regs/thr:" : "SM register pressure:", innerX, barY + 10);

      rrect(ctx, barX, barY, barW, barH, 4);
      ctx.fillStyle = "rgba(148, 184, 224, 0.14)";
      ctx.fill();

      const ceilingX = barX + barW * 0.68;
      const usedRatio = isFrost
        ? 0.62 + 0.03 * Math.sin(t * 2.5)
        : 0.84 + 0.08 * Math.sin(t * 3.1);
      rrect(ctx, barX, barY, barW * usedRatio, barH, 4);
      ctx.fillStyle = isFrost ? C.ok : C.err;
      ctx.fill();

      ctx.strokeStyle = C.text;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ceilingX, barY - 4);
      ctx.lineTo(ceilingX, barY + barH + 4);
      ctx.stroke();

      ctx.fillStyle = C.text;
      ctx.font = fontSpec(10, 600, false);
      ctx.fillText("64 cap", ceilingX + 4, barY + 10);
    }

    if (showGGUF) drawLane(pad, false);
    if (showFROST) drawLane(both ? pad + laneH + laneGap : pad, true);
  });

  /* =========================================================
     2A. FROST BLOCK ANATOMY CANVAS (128 weights, dual bank)
     ========================================================= */
  const frostState = { type: "frost3", bank: 0 };
  const frostCaption = document.getElementById("frostCaption");
  const frostSpecs = {
    frost3: {
      title: "FROST3 (GGUF type 160 · 60 bytes / 128 weights = 3.75 bpw)",
      shortTitle: "FROST3 · 60 B / 128 wts = 3.75 bpw",
      scaleB: 2,
      idxB: 10,
      idxLabel: "16 × 5-bit table idx",
      idxShort: "16×5b LUT",
      wtB: 48,
      wtLabel: "128 × 3-bit LUT idx",
      wtShort: "128×3b weights",
      totalB: 60,
      bpw: "3.75 bpw",
      caption:
        "GGUF type 160 (FROST3): 2 B FP16 scale (sign bit selects Bank 0 or 1) + 10 B group indices (16 × 5-bit) + 48 B weight lookups (128 × 3-bit) = 60 bytes per 128 weights.",
    },
    frost4: {
      title: "FROST4 (GGUF type 161 · 74 bytes / 128 weights = 4.625 bpw)",
      shortTitle: "FROST4 · 74 B / 128 wts = 4.625 bpw",
      scaleB: 2,
      idxB: 8,
      idxLabel: "16 × 4-bit table idx",
      idxShort: "16×4b LUT",
      wtB: 64,
      wtLabel: "128 × signed 4-bit",
      wtShort: "128×4b signed",
      totalB: 74,
      bpw: "4.625 bpw",
      caption:
        "GGUF type 161 (FROST4): 2 B FP16 scale (sign bit selects Bank 0 or 1) + 8 B group indices (16 × 4-bit) + 64 B signed 4-bit weights = 74 bytes per 128 weights.",
    },
    frost35: {
      title: "FROST3.5 (Asymmetric · gate/up FROST3 + down FROST4 = ~4.04 bpw)",
      shortTitle: "FROST3.5 · Asymmetric ~4.04 bpw",
      scaleB: 2,
      idxB: 9.3,
      idxLabel: "gate/up 5b · down 4b",
      idxShort: "5b / 4b",
      wtB: 53.3,
      wtLabel: "gate/up 3b · down 4b",
      wtShort: "3b up / 4b down",
      totalB: 64.7,
      bpw: "~4.04 bpw",
      caption:
        "FROST3.5 assigns FROST3 (3.75 bpw) to gate and up projections and FROST4 (4.625 bpw) to the residual-facing down projection for ~4.04 bpw average.",
    },
  };

  bindSegmented("[data-frost-type]", "data-frost-type", (val) => {
    frostState.type = val;
    if (frostCaption) frostCaption.textContent = frostSpecs[val].caption;
  });
  bindSegmented("[data-frost-bank]", "data-frost-bank", (val) => {
    frostState.bank = Number(val);
  });

  registerCanvas("frostCanvas", (ctx, w, h, t) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 32);

    const spec = frostSpecs[frostState.type];
    const compact = w < 620;
    const pad = compact ? 12 : 28;
    const innerW = w - pad * 2;

    ctx.fillStyle = C.text;
    ctx.font = fontSpec(compact ? 12 : 15, 700, true);
    ctx.fillText(compact ? spec.shortTitle : spec.title, pad, pad + 12);

    // Byte layout bar
    const barY = pad + 28;
    const barH = 60;
    const scaleW = compact ? 68 : Math.max(96, innerW * 0.13);
    const idxW = compact ? 84 : Math.max(134, innerW * (spec.idxB / spec.totalB) * 1.15);
    const wtW = innerW - scaleW - idxW - 12;

    const segs = [
      { x: pad, w: scaleW, label: compact ? "2 B scale" : "FP16 scale", sub: compact ? "sign bit" : "2 B · sign bit", color: C.warn },
      { x: pad + scaleW + 6, w: idxW, label: `${spec.idxB} B`, sub: compact ? spec.idxShort : spec.idxLabel, color: C.cobalt },
      { x: pad + scaleW + idxW + 12, w: wtW, label: `${spec.wtB} B wts`, sub: compact ? spec.wtShort : spec.wtLabel, color: C.ice },
    ];

    segs.forEach((s) => {
      rrect(ctx, s.x, barY, s.w, barH, 6);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      rrect(ctx, s.x + 1, barY + 1, s.w - 2, 4, 2);
      ctx.fillStyle = s.color;
      ctx.fill();

      const maxTW = s.w - 12;
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 11 : 13, 700, true);
      ctx.fillText(fitText(ctx, s.label, maxTW), s.x + 6, barY + 26);
      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(compact ? 10 : 12, 400, false);
      ctx.fillText(fitText(ctx, s.sub, maxTW), s.x + 6, barY + 44);
    });

    // 16 groups of 8 weights
    const gridY = barY + barH + 24;
    const activeGroup = Math.floor(t * 1.4) % 16;
    const activeWeight = Math.floor(t * 5.6) % 8;

    ctx.fillStyle = C.muted;
    ctx.font = fontSpec(compact ? 11 : 12, 500, false);
    ctx.fillText(
      compact
        ? `16×8 = 128 wts · Group #${activeGroup + 1}, wt #${activeWeight + 1}`
        : `16 groups × 8 weights = 128 weights · Active group #${activeGroup + 1}, weight #${activeWeight + 1}`,
      pad,
      gridY - 7
    );

    const gGap = compact ? 2 : 5;
    const gw = (innerW - gGap * 15) / 16;
    const gh = compact ? 28 : 34;
    for (let g = 0; g < 16; g++) {
      const gx = pad + g * (gw + gGap);
      const isAct = g === activeGroup;
      rrect(ctx, gx, gridY, gw, gh, 3);
      ctx.fillStyle = isAct ? "rgba(77, 163, 255, 0.25)" : C.panel;
      ctx.fill();
      ctx.strokeStyle = isAct ? C.cobalt : C.line;
      ctx.lineWidth = isAct ? 1.5 : 1;
      ctx.stroke();

      const cols = 4;
      const dx = Math.max(2, (gw - 4) / cols);
      for (let wi = 0; wi < 8; wi++) {
        const cx = gx + 2 + (wi % cols) * dx + dx * 0.5;
        const cy = gridY + 8 + Math.floor(wi / cols) * (compact ? 11 : 14);
        ctx.fillStyle = isAct && wi === activeWeight ? C.ok : isAct ? C.ice : "rgba(149, 173, 199, 0.35)";
        ctx.beginPath();
        ctx.arc(cx, cy, isAct && wi === activeWeight ? 2.6 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Lower Dual Codebook Banks + INT8 Output (2+1 stacked on narrow mobile, 3 cols on desktop)
    const bankY = gridY + gh + 28;
    const p1 = (t * 1.8) % 1;
    const srcX = pad + activeGroup * (gw + gGap) + gw * 0.5;
    const srcY = gridY + gh;

    if (!compact) {
      const bankH = h - bankY - 18;
      const bankGap = 14;
      const bankW = (innerW - bankGap * 2) / 3;
      const bankBoxes = [
        { idx: 0, title: "Codebook Bank 0", sub: "Sign bit = 0 (+scale)", active: frostState.bank === 0 },
        { idx: 1, title: "Codebook Bank 1", sub: "Sign bit = 1 (-scale)", active: frostState.bank === 1 },
      ];

      bankBoxes.forEach((bk, i) => {
        const bx = pad + i * (bankW + bankGap);
        rrect(ctx, bx, bankY, bankW, bankH, 7);
        ctx.fillStyle = bk.active ? C.panelHi : "#0f1c2b";
        ctx.fill();
        ctx.strokeStyle = bk.active ? C.warn : C.line;
        ctx.lineWidth = bk.active ? 1.8 : 1;
        ctx.stroke();

        ctx.fillStyle = bk.active ? C.text : C.muted;
        ctx.font = fontSpec(13, 700, true);
        ctx.fillText(bk.title, bx + 10, bankY + 22);
        ctx.fillStyle = bk.active ? C.warn : C.muted;
        ctx.font = fontSpec(11, 500, false);
        ctx.fillText(bk.sub, bx + 10, bankY + 38);

        const cells = 8;
        const cw = (bankW - 20 - (cells - 1) * 3) / cells;
        const cy = bankY + 50;
        const ch = Math.max(18, bankH - 62);
        for (let c = 0; c < cells; c++) {
          const hit = bk.active && c === activeWeight;
          ctx.fillStyle = hit ? C.ok : bk.active ? "rgba(251, 191, 36, 0.22)" : "rgba(148, 184, 224, 0.08)";
          ctx.fillRect(bx + 10 + c * (cw + 3), cy, cw, ch);
        }
      });

      const outX = pad + (bankW + bankGap) * 2;
      rrect(ctx, outX, bankY, bankW, bankH, 7);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = C.ok;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = C.ok;
      ctx.font = fontSpec(13, 700, true);
      ctx.fillText("INT8 K32 Output", outX + 10, bankY + 22);
      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(11, 400, false);
      ctx.fillText("Decoded in shared mem", outX + 10, bankY + 38);
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(16, 700, true);
      ctx.fillText(spec.bpw, outX + 10, bankY + bankH - 18);

      const dstBankX = pad + frostState.bank * (bankW + bankGap) + bankW * 0.5;
      ctx.save();
      ctx.strokeStyle = C.warn;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(srcX, srcY + 2);
      ctx.lineTo(dstBankX, bankY - 2);
      ctx.stroke();
      ctx.restore();
      drawPacket(ctx, lerp(srcX, dstBankX, p1), lerp(srcY + 2, bankY - 2, p1), 3.6, C.warn);

      const bRight = pad + frostState.bank * (bankW + bankGap) + bankW;
      const midY = bankY + bankH * 0.55;
      drawArrow(ctx, bRight + 2, midY, outX - 3, midY, C.ok, 1.8);
      drawPacket(ctx, lerp(bRight + 4, outX - 6, p1), midY, 3.6, C.ok);
    } else {
      // Narrow phone: 2 banks side-by-side + full-width INT8 output below
      const bankH = 98;
      const bankGap = 10;
      const bankW = (innerW - bankGap) / 2;
      [0, 1].forEach((idx) => {
        const bx = pad + idx * (bankW + bankGap);
        const active = frostState.bank === idx;
        rrect(ctx, bx, bankY, bankW, bankH, 7);
        ctx.fillStyle = active ? C.panelHi : "#0f1c2b";
        ctx.fill();
        ctx.strokeStyle = active ? C.warn : C.line;
        ctx.lineWidth = active ? 1.8 : 1;
        ctx.stroke();

        ctx.fillStyle = active ? C.text : C.muted;
        ctx.font = fontSpec(12, 700, true);
        ctx.fillText(`Bank ${idx}`, bx + 10, bankY + 20);
        ctx.fillStyle = active ? C.warn : C.muted;
        ctx.font = fontSpec(10, 500, false);
        ctx.fillText(idx === 0 ? "Sign + (0)" : "Sign - (1)", bx + 10, bankY + 35);

        const cells = 8;
        const cw = (bankW - 20 - (cells - 1) * 2) / cells;
        for (let c = 0; c < cells; c++) {
          const hit = active && c === activeWeight;
          ctx.fillStyle = hit ? C.ok : active ? "rgba(251, 191, 36, 0.22)" : "rgba(148, 184, 224, 0.08)";
          ctx.fillRect(bx + 10 + c * (cw + 2), bankY + 46, cw, 38);
        }
      });

      const outY = bankY + bankH + 20;
      const outH = h - outY - 14;
      rrect(ctx, pad, outY, innerW, outH, 7);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = C.ok;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = C.ok;
      ctx.font = fontSpec(12, 700, true);
      ctx.fillText("INT8 K32 Tensor Core Output", pad + 12, outY + 24);
      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(11, 400, false);
      ctx.fillText("Decoded in shared mem · " + spec.bpw, pad + 12, outY + 44);

      const dstBankX = pad + frostState.bank * (bankW + bankGap) + bankW * 0.5;
      ctx.save();
      ctx.strokeStyle = C.warn;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(srcX, srcY + 2);
      ctx.lineTo(dstBankX, bankY - 2);
      ctx.stroke();
      ctx.restore();
      drawPacket(ctx, lerp(srcX, dstBankX, p1), lerp(srcY + 2, bankY - 2, p1), 3.2, C.warn);
      drawArrow(ctx, dstBankX, bankY + bankH + 1, dstBankX, outY - 2, C.ok, 1.8);
    }
  });

  /* =========================================================
     2B. RESIDUAL STREAM ASYMMETRIC PACKING CANVAS
     ========================================================= */
  const ffnState = { mode: "frost35" };
  bindSegmented("[data-ffn-mode]", "data-ffn-mode", (val) => {
    ffnState.mode = val;
  });

  registerCanvas("residualCanvas", (ctx, w, h, t) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 28);

    const asym = ffnState.mode === "frost35";
    const compact = w < 440;
    const pad = compact ? 12 : 18;
    const resY = h - 52;
    const addX = w * 0.78;

    ctx.strokeStyle = asym ? C.ok : C.err;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(pad, resY);
    ctx.lineTo(w - pad, resY);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    for (let x = pad; x <= w - pad; x += 4) {
      const after = x > addX;
      const amp = after ? (asym ? 2.2 : 11.5) : 1.5;
      const freq = after ? (asym ? 0.08 : 0.24) : 0.06;
      const y = resY + Math.sin(x * freq - t * 6) * amp;
      if (x === pad) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = asym ? "rgba(52, 211, 153, 0.9)" : "rgba(248, 113, 113, 0.95)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = C.text;
    ctx.font = fontSpec(compact ? 11 : 12, 600, false);
    ctx.fillText(
      fitText(
        ctx,
        asym ? "Residual stream (40 layers): clean signal preserved" : "Residual stream (40 layers): down-proj noise propagates",
        w - pad * 2
      ),
      pad,
      h - 16
    );

    const boxW = Math.min(118, (w - pad * 2 - 36) / 3.15);
    const boxH = 54;
    const gateBox = { x: pad, y: 24, w: boxW, h: boxH, title: "gate", sub: "3.75 bpw", c: C.ice };
    const upBox = { x: pad, y: 98, w: boxW, h: boxH, title: "up", sub: "3.75 bpw", c: C.ice };
    const actBox = { x: pad + boxW + (compact ? 18 : 38), y: 60, w: boxW * 0.92, h: boxH, title: "Act", sub: "Damps err", c: C.cobalt };
    const downBox = {
      x: Math.min(w - pad - boxW, addX - boxW * 0.5),
      y: 60,
      w: boxW,
      h: boxH,
      title: "down",
      sub: asym ? "4.625 bpw" : "3.75 bpw",
      c: asym ? C.ok : C.err,
    };
    const downCenter = downBox.x + downBox.w * 0.5;

    [gateBox, upBox, actBox, downBox].forEach((b) => {
      rrect(ctx, b.x, b.y, b.w, b.h, 6);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = b.c;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(12, 700, true);
      ctx.fillText(b.title, b.x + 8, b.y + 22);
      ctx.fillStyle = b.c;
      ctx.font = fontSpec(11, 500, false);
      ctx.fillText(b.sub, b.x + 8, b.y + 40);
    });

    drawArrow(ctx, gateBox.x + gateBox.w, gateBox.y + 27, actBox.x - 3, actBox.y + 18, C.ice, 1.5);
    drawArrow(ctx, upBox.x + upBox.w, upBox.y + 27, actBox.x - 3, actBox.y + 38, C.ice, 1.5);
    drawArrow(ctx, actBox.x + actBox.w, actBox.y + 27, downBox.x - 3, downBox.y + 27, C.cobalt, 1.5);
    drawArrow(ctx, downCenter, downBox.y + downBox.h, downCenter, resY - 8, downBox.c, 2);

    const p = (t * 0.9) % 1;
    drawPacket(ctx, lerp(gateBox.x + gateBox.w, actBox.x - 4, p), lerp(gateBox.y + 27, actBox.y + 18, p), 3.2, C.ice);
    drawPacket(ctx, lerp(upBox.x + upBox.w, actBox.x - 4, p), lerp(upBox.y + 27, actBox.y + 38, p), 3.2, C.ice);
    drawPacket(ctx, lerp(actBox.x + actBox.w, downBox.x - 4, p), actBox.y + 27, 3.2, C.cobalt);
    drawPacket(ctx, downCenter, lerp(downBox.y + downBox.h + 2, resY - 10, p), 3.8, downBox.c);

    ctx.fillStyle = C.panelHi;
    ctx.strokeStyle = downBox.c;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(downCenter, resY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.text;
    ctx.font = fontSpec(13, 700, true);
    ctx.textAlign = "center";
    ctx.fillText("+", downCenter, resY + 4.5);
    ctx.textAlign = "left";
  });

  /* =========================================================
     3. FIDELITY VS BIT BUDGET (Worked Example 1)
     ========================================================= */
  const fidData = [
    {
      id: "frost4",
      name: "FROST4 (GPTAQ)",
      shortName: "FROST4",
      gb: 20.46,
      mainFlips: 94,
      mainP90: 9,
      mainCvar: 0.4259,
      mainTv: 0.03309,
      holdFlips: 17,
      holdP90: 0,
      holdCvar: 0.3968,
      holdTv: 0.03101,
      frost: true,
    },
    {
      id: "iq4xs",
      name: "UD-IQ4_XS",
      shortName: "UD-IQ4_XS",
      gb: 19.11,
      mainFlips: 125,
      mainP90: 12,
      mainCvar: 0.4761,
      mainTv: 0.03637,
      holdFlips: 22,
      holdP90: 2,
      holdCvar: 0.4455,
      holdTv: 0.03342,
      frost: false,
    },
    {
      id: "frost35",
      name: "FROST3.5",
      shortName: "FROST3.5",
      gb: 18.28,
      mainFlips: 162,
      mainP90: 11,
      mainCvar: 0.4973,
      mainTv: null,
      holdFlips: 31,
      holdP90: 3,
      holdCvar: 0.4878,
      holdTv: null,
      frost: true,
    },
    {
      id: "frost3",
      name: "FROST3",
      shortName: "FROST3",
      gb: 17.18,
      mainFlips: 194,
      mainP90: 17,
      mainCvar: 0.5535,
      mainTv: null,
      holdFlips: 39,
      holdP90: 4,
      holdCvar: 0.5127,
      holdTv: null,
      frost: true,
    },
    {
      id: "iq3s",
      name: "IQ3_S",
      shortName: "IQ3_S",
      gb: 17.6,
      mainFlips: 248,
      mainP90: null,
      mainCvar: null,
      mainTv: null,
      holdFlips: null,
      holdP90: null,
      holdCvar: null,
      holdTv: null,
      frost: false,
    },
    {
      id: "iq3xxs",
      name: "IQ3_XXS",
      shortName: "IQ3_XXS",
      gb: 16.5,
      mainFlips: 305,
      mainP90: null,
      mainCvar: null,
      mainTv: null,
      holdFlips: null,
      holdP90: null,
      holdCvar: null,
      holdTv: null,
      frost: false,
    },
  ];

  const fidState = { split: "main", metric: "flips", selected: 0, animProg: 1, hitRects: [] };
  const fidCaption = document.getElementById("fidelityCaption");

  function updateFidCaption() {
    if (!fidCaption) return;
    const item = fidData[fidState.selected] || fidData[0];
    if (fidState.split === "main") {
      const p90Str = item.mainP90 !== null ? ` (${item.mainP90} at p >= 0.90)` : "";
      const cvarStr = item.mainCvar !== null ? ` · CVaR 1% ${item.mainCvar.toFixed(4)}` : "";
      const tvStr = item.mainTv !== null ? ` · Mean TV ${item.mainTv.toFixed(5)}` : "";
      fidCaption.textContent = `${item.name} (${item.gb.toFixed(2)} GB shard): ${item.mainFlips} strong 1-nat flips on 24,249 main positions${p90Str}${cvarStr}${tvStr}.`;
    } else {
      const safeItem = item.holdFlips !== null ? item : fidData[0];
      const tvStr = safeItem.holdTv !== null ? ` · Mean TV ${safeItem.holdTv.toFixed(5)}` : "";
      fidCaption.textContent = `${safeItem.name} (${safeItem.gb.toFixed(2)} GB shard): ${safeItem.holdFlips} strong 1-nat flips on 7,738 holdout positions (${safeItem.holdP90} at p >= 0.90) · CVaR 1% ${safeItem.holdCvar.toFixed(4)}${tvStr}.`;
    }
  }

  bindSegmented("[data-fid-split]", "data-fid-split", (val) => {
    fidState.split = val;
    fidState.animProg = 0;
    if (val === "holdout" && fidState.selected > 3) fidState.selected = 0;
    updateFidCaption();
  });
  bindSegmented("[data-fid-metric]", "data-fid-metric", (val) => {
    fidState.metric = val;
    fidState.animProg = 0;
    updateFidCaption();
  });

  registerCanvas(
    "fidelityCanvas",
    (ctx, w, h, t) => {
      fidState.animProg = reduceMotion ? 1 : Math.min(1, fidState.animProg + 0.06);
      const ease = 1 - Math.pow(1 - fidState.animProg, 3);

      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, w, h);
      drawGrid(ctx, w, h, 36);

      const compact = w < 700;
      const pad = compact ? 12 : 26;
      const rows = fidData.filter((d) => {
        if (fidState.metric === "cvar") return fidState.split === "main" ? d.mainCvar !== null : d.holdCvar !== null;
        if (fidState.split === "holdout") return d.holdFlips !== null;
        return true;
      });

      const leftW = compact ? w - pad * 2 : w * 0.56;
      const rightX = pad + leftW + 22;
      const rightW = w - rightX - pad;

      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 15, 700, true);
      const chartTitle =
        fidState.metric === "flips"
          ? `1-nat flips (${fidState.split === "main" ? "24,249 main" : "7,738 holdout"} · lower is better)`
          : fidState.metric === "cvar"
            ? `Worst 1% drift CVaR (${fidState.split === "main" ? "main" : "holdout"} · lower is better)`
            : "Shard GB vs flips (bottom-left best)";
      ctx.fillText(fitText(ctx, chartTitle, leftW), pad, pad + 12);

      fidState.hitRects = [];

      if (fidState.metric === "size") {
        const px = pad + 38;
        const py = pad + 30;
        const pw = leftW - 50;
        const ph = compact ? h * 0.44 : h - pad * 2 - 64;

        ctx.strokeStyle = C.lineStrong;
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, pw, ph);

        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(10, 500, false);
        ctx.fillText("16.5 GB", px, py + ph + 14);
        ctx.textAlign = "right";
        ctx.fillText("20.5 GB", px + pw, py + ph + 14);
        ctx.textAlign = "left";
        ctx.fillText("310", pad, py + 10);
        ctx.fillText("80", pad, py + ph);

        const frostPts = fidData
          .filter((d) => d.frost)
          .map((d) => ({
            x: px + ((d.gb - 16.2) / 4.8) * pw,
            y: py + ph - ((320 - d.mainFlips) / 240) * ph * 0.85 - 10,
          }));
        ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        frostPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        fidData.forEach((d, idx) => {
          const cx = px + ((d.gb - 16.2) / 4.8) * pw;
          const cy = py + ph - ((320 - d.mainFlips) / 240) * ph * 0.85 - 10;
          const sel = idx === fidState.selected;
          const rad = (sel ? 8 : 5.5) * ease;
          ctx.fillStyle = d.frost ? C.ice : C.muted;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
          if (sel) {
            ctx.strokeStyle = C.ok;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.fillStyle = d.frost ? C.text : C.muted;
          ctx.font = fontSpec(10, sel ? 700 : 500, false);
          ctx.fillText(`${d.shortName} (${d.mainFlips})`, Math.min(cx + 8, px + pw - 74), cy + 4);
          fidState.hitRects.push({ idx, x: cx - 16, y: cy - 12, w: 96, h: 24 });
        });
      } else {
        const topY = pad + 28;
        const chartH = compact ? h * 0.46 : h - pad * 2 - 40;
        const rowH = Math.min(54, chartH / rows.length);
        const labelW = compact ? 84 : 132;
        const maxVal =
          fidState.metric === "cvar"
            ? 0.62
            : fidState.split === "main"
              ? 320
              : 44;

        rows.forEach((d, i) => {
          const origIdx = fidData.indexOf(d);
          const ry = topY + i * rowH;
          const sel = origIdx === fidState.selected;
          const val =
            fidState.metric === "cvar"
              ? fidState.split === "main"
                ? d.mainCvar
                : d.holdCvar
              : fidState.split === "main"
                ? d.mainFlips
                : d.holdFlips;

          const barMaxW = Math.max(40, leftW - labelW - 58);
          const bw = Math.max(8, (val / maxVal) * barMaxW * ease);

          if (sel) {
            rrect(ctx, pad - 4, ry - 1, leftW + 4, rowH - 4, 5);
            ctx.fillStyle = "rgba(77, 163, 255, 0.12)";
            ctx.fill();
          }

          ctx.fillStyle = d.frost ? C.text : C.muted;
          ctx.font = fontSpec(compact ? 11 : 13, sel ? 700 : 500, false);
          ctx.fillText(compact ? d.shortName : d.name, pad, ry + rowH * 0.52);

          rrect(ctx, pad + labelW, ry + 5, bw, Math.max(12, rowH - 16), 4);
          ctx.fillStyle = d.frost ? (d.id === "frost4" ? C.ok : C.ice) : "rgba(149, 173, 199, 0.42)";
          ctx.fill();

          ctx.fillStyle = C.text;
          ctx.font = fontSpec(11, 700, false);
          const labelVal = fidState.metric === "cvar" ? val.toFixed(4) : `${val}`;
          ctx.fillText(labelVal, pad + labelW + bw + 6, ry + rowH * 0.52);

          fidState.hitRects.push({ idx: origIdx, x: pad - 4, y: ry - 1, w: leftW + 4, h: rowH - 2 });
        });
      }

      // Inspector panel
      const panelX = compact ? pad : rightX;
      const panelY = compact ? h * 0.58 : pad + 26;
      const panelW = compact ? w - pad * 2 : rightW;
      const panelH = compact ? h - panelY - 12 : h - pad * 2 - 26;

      rrect(ctx, panelX, panelY, panelW, panelH, 8);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = C.lineStrong;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const selItem = fidData[fidState.selected] || fidData[0];
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 14, 700, true);
      ctx.fillText(`Inspector: ${selItem.name}`, panelX + 12, panelY + 22);

      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(10, 500, false);
      ctx.fillText(fitText(ctx, "Vocab drift vs BF16 (e = 2.718× margin)", panelW - 24), panelX + 12, panelY + 38);

      const tokY = panelY + 50;
      const tokH = Math.max(42, panelH - 96);
      const driftRatio = selItem.mainFlips / 305;
      const wave = 0.5 + 0.5 * Math.sin(t * 1.8);
      const refProbs = [0.68, 0.21, 0.07, 0.04];
      const qProbs = [
        Math.max(0.24, 0.68 - driftRatio * 0.42 * wave),
        Math.min(0.62, 0.21 + driftRatio * 0.36 * wave),
        0.07 + driftRatio * 0.04 * wave,
        0.04 + driftRatio * 0.02 * wave,
      ];
      const flipped = qProbs[1] > qProbs[0];
      const names = ["Top", "Runner-up", "#3", "Tail"];
      const colW = (panelW - 24 - 24) / 4;

      for (let k = 0; k < 4; k++) {
        const cx = panelX + 12 + k * (colW + 8);
        const hRef = refProbs[k] * tokH;
        const hQ = qProbs[k] * tokH;

        ctx.fillStyle = "rgba(186, 214, 244, 0.35)";
        ctx.fillRect(cx, tokY + tokH - hRef, colW * 0.44, hRef);

        ctx.fillStyle = flipped && k <= 1 ? C.err : selItem.frost ? C.ok : C.warn;
        ctx.fillRect(cx + colW * 0.5, tokY + tokH - hQ, colW * 0.44, hQ);

        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(10, 500, false);
        ctx.fillText(names[k], cx, tokY + tokH + 13);
      }

      ctx.fillStyle = flipped ? C.err : C.ok;
      ctx.font = fontSpec(11, 600, false);
      ctx.fillText(
        fitText(
          ctx,
          flipped
            ? "Confident flip (runner-up overtakes BF16)"
            : `Rank preserved · ${selItem.gb.toFixed(2)} GB · ${selItem.mainFlips} flips`,
          panelW - 24
        ),
        panelX + 12,
        panelY + panelH - 12
      );
    },
    (evt, mx, my) => {
      if (evt !== "click" && evt !== "move") return;
      for (const r of fidState.hitRects) {
        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
          if (fidState.selected !== r.idx) {
            fidState.selected = r.idx;
            updateFidCaption();
          }
          break;
        }
      }
    }
  );

  /* =========================================================
     4A. 24 GB VRAM PACKING & PINNED RAM HIERARCHY
     ========================================================= */
  const vramProfiles = {
    frost3: {
      label: "FROST3 · 262,144-token INT8 KV (All-VRAM)",
      shortLabel: "FROST3 · 262K All-VRAM",
      weightsMB: 17592,
      kvMB: 4120,
      overheadMB: 665,
      peakMB: 22377,
      freeMB: 1745,
      ramStreamGB: 0,
      pass: true,
      speed: "262K INT8 KV (or 229K FP16)",
      caption:
        "FROST3 (17.18 GB shard) fits a full 262,144-token INT8 KV cache at 22,377 MB peak VRAM (~1,745 MB free headroom) and even fits 229,376 tokens in FP16 KV.",
    },
    frost35: {
      label: "FROST3.5 · 262,144-token INT8 KV (All-VRAM)",
      shortLabel: "FROST3.5 · 262K All-VRAM",
      weightsMB: 18719,
      kvMB: 4120,
      overheadMB: 714,
      peakMB: 23553,
      freeMB: 569,
      ramStreamGB: 0,
      pass: true,
      speed: "189.6 tok/s at 262K · 224 to 238 short",
      caption:
        "FROST3.5 (18.28 GB shard) fits the full 262,144-token INT8 KV cache on GPU at 23,553 MB peak (569 MB free headroom) and generates at 189.6 tok/s after 261,888 tokens.",
    },
    frost4_naive: {
      label: "FROST4 · Naive 131,072-token All-VRAM (Breaches floor)",
      shortLabel: "FROST4 · Naive 131K",
      weightsMB: 20951,
      kvMB: 2580,
      overheadMB: 754,
      peakMB: 24285,
      freeMB: 304,
      ramStreamGB: 0,
      pass: false,
      speed: "Fails 512 MB safety floor",
      caption:
        "Naive all-VRAM FROST4 + 131K INT8 KV peaks at 24,285 MB, leaving only ~304 MB free on a 24,122 MB card and failing the 512 MB operational headroom floor.",
    },
    frost4_stream: {
      label: "FROST4 · Streamed 262K (--kv-resident 65536)",
      shortLabel: "FROST4 · Streamed 262K",
      weightsMB: 20951,
      kvMB: 990,
      overheadMB: 1425,
      peakMB: 23366,
      freeMB: 756,
      ramStreamGB: 2.58,
      pass: true,
      speed: "195.6 to 226.8 tok/s · 5K prefill",
      caption:
        "Keeping all 10,240 experts on GPU while streaming older KV pages to 2.58 GB of cudaHostAlloc pinned RAM unlocks 262K context on FROST4 with ~756 MB free VRAM.",
    },
  };

  const vramState = { key: "frost35", curW: 18719, curK: 4120, curO: 714 };
  const vramCaption = document.getElementById("vramCaption");

  bindSegmented("[data-vram-profile]", "data-vram-profile", (val) => {
    vramState.key = val;
    if (vramCaption) vramCaption.textContent = vramProfiles[val].caption;
  });

  registerCanvas("vramCanvas", (ctx, w, h, t) => {
    const prof = vramProfiles[vramState.key];
    const k = reduceMotion ? 1 : 0.14;
    vramState.curW = lerp(vramState.curW, prof.weightsMB, k);
    vramState.curK = lerp(vramState.curK, prof.kvMB, k);
    vramState.curO = lerp(vramState.curO, prof.overheadMB, k);

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 36);

    const compact = w < 640;
    const pad = compact ? 12 : 26;
    const innerW = w - pad * 2;
    const totalCap = 24576;

    // Header
    ctx.fillStyle = C.text;
    ctx.font = fontSpec(compact ? 12 : 15, 700, true);
    ctx.fillText(compact ? prof.shortLabel : prof.label, pad, pad + 12);

    ctx.textAlign = "right";
    ctx.fillStyle = prof.pass ? C.ok : C.err;
    ctx.font = fontSpec(compact ? 11 : 14, 700, true);
    ctx.fillText(prof.pass ? `PASS · ${prof.freeMB} MB free` : `FAIL · ${prof.freeMB} MB free`, w - pad, pad + 12);
    ctx.textAlign = "left";

    // Tier 1: GPU GDDR6X Bar
    const barY = pad + 30;
    const barH = 58;
    rrect(ctx, pad, barY, innerW, barH, 7);
    ctx.fillStyle = "#101e2e";
    ctx.fill();
    ctx.strokeStyle = prof.pass ? C.lineStrong : C.err;
    ctx.lineWidth = prof.pass ? 1.2 : 1.8;
    ctx.stroke();

    const wPx = (vramState.curW / totalCap) * innerW;
    const kPx = (vramState.curK / totalCap) * innerW;
    const oPx = (vramState.curO / totalCap) * innerW;

    rrect(ctx, pad + 2, barY + 2, Math.max(0, wPx - 2), barH - 4, 5);
    ctx.fillStyle = "#1f6feb";
    ctx.fill();

    ctx.fillStyle = C.ice;
    ctx.fillRect(pad + wPx, barY + 2, Math.max(4, kPx), barH - 4);

    ctx.fillStyle = C.violet;
    ctx.fillRect(pad + wPx + kPx, barY + 2, Math.max(4, oPx), barH - 4);

    ctx.fillStyle = "#ffffff";
    ctx.font = fontSpec(compact ? 11 : 13, 700, true);
    ctx.fillText(
      compact ? "10,240 Experts + Q8_0 (GPU)" : "10,240 Experts + Q8_0 Shared (Pinned on GPU)",
      pad + 10,
      barY + 24
    );
    ctx.font = fontSpec(11, 500, false);
    ctx.fillText(`${Math.round(vramState.curW).toLocaleString()} MB · GDDR6X 936 GB/s`, pad + 10, barY + 43);

    const floorX = pad + ((24122 - 512) / totalCap) * innerW;
    const usableX = pad + (24122 / totalCap) * innerW;
    ctx.strokeStyle = prof.pass ? C.ok : C.err;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(floorX, barY - 6);
    ctx.lineTo(floorX, barY + barH + 8);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = C.muted;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(usableX, barY - 4);
    ctx.lineTo(usableX, barY + barH + 4);
    ctx.stroke();

    // Legend cleanly positioned above the DMA routing channel
    const legY = barY + barH + 22;
    ctx.fillStyle = C.muted;
    ctx.font = fontSpec(compact ? 10 : 12, 500, false);
    ctx.fillText(
      fitText(ctx, `Peak ${prof.peakMB.toLocaleString()} / 24,122 MB · 512 MB floor · ${prof.speed}`, innerW),
      pad,
      legY
    );

    const tiers = [
      {
        title: "Host Pinned RAM",
        stat: prof.ramStreamGB > 0 ? `10.73 GB N-gram + ${prof.ramStreamGB} GB KV` : "10.73 GB IQ4_NL N-gram",
        sub: prof.ramStreamGB > 0 ? "Streaming cold KV pages via PCIe" : "--ple-io ram · 0 MB VRAM",
        color: C.ice,
        streaming: prof.ramStreamGB > 0,
      },
      {
        title: "Host CPU Vision",
        stat: "mmproj-F16 (~858 MB)",
        sub: "0 MB VRAM · 1.15 s median (14 imgs)",
        color: C.ok,
        streaming: false,
      },
      {
        title: "NVMe / SSD Spill",
        stat: "0 bytes locked",
        sub: "--conversation-spill-mib 0",
        color: C.muted,
        locked: true,
      },
    ];

    if (!compact) {
      // Desktop: 3 columns with dedicated unobstructed DMA channel
      const tierY = legY + 38;
      const tierH = h - tierY - 18;
      const tGap = 16;
      const tW = (innerW - tGap * 2) / 3;

      if (prof.ramStreamGB > 0) {
        // Route orthogonal PCIe DMA bus cleanly in the gap between legend and cards
        const kvCenterX = pad + wPx + kPx * 0.5;
        const ramCenterX = pad + tW * 0.5;
        const channelY = legY + 20;
        ctx.save();
        ctx.strokeStyle = C.ice;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(kvCenterX, barY + barH + 2);
        ctx.lineTo(kvCenterX, channelY);
        ctx.lineTo(ramCenterX, channelY);
        ctx.lineTo(ramCenterX, tierY - 2);
        ctx.stroke();
        ctx.restore();

        for (let p = 0; p < 3; p++) {
          const prog = ((t * 0.75 + p / 3) % 1 + 1) % 1;
          const up = p % 2 === 0;
          const u = up ? prog : 1 - prog;
          let px, py;
          if (u < 0.15) {
            px = ramCenterX;
            py = lerp(tierY - 2, channelY, u / 0.15);
          } else if (u < 0.85) {
            px = lerp(ramCenterX, kvCenterX, (u - 0.15) / 0.7);
            py = channelY;
          } else {
            px = kvCenterX;
            py = lerp(channelY, barY + barH + 2, (u - 0.85) / 0.15);
          }
          drawPacket(ctx, px, py, 3.8, up ? C.ok : C.ice);
        }
      }

      tiers.forEach((tr, i) => {
        const tx = pad + i * (tW + tGap);
        rrect(ctx, tx, tierY, tW, tierH, 8);
        ctx.fillStyle = tr.locked ? "#0e1926" : C.panel;
        ctx.fill();
        ctx.strokeStyle = tr.streaming ? C.ice : tr.color;
        ctx.lineWidth = tr.streaming ? 2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = C.text;
        ctx.font = fontSpec(14, 700, true);
        ctx.fillText(tr.title, tx + 12, tierY + 24);
        ctx.fillStyle = tr.color;
        ctx.font = fontSpec(12, 600, false);
        ctx.fillText(tr.stat, tx + 12, tierY + 46);
        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(11, 400, false);
        ctx.fillText(tr.sub, tx + 12, tierY + 66);

        const ay = tierY + 84;
        const ah = Math.min(26, Math.max(18, tierH - 98));
        if (tr.streaming || i === 0) {
          const cols = 8;
          const cw = (tW - 24 - (cols - 1) * 3) / cols;
          const hit = Math.floor(t * 5) % cols;
          for (let c = 0; c < cols; c++) {
            const on = tr.streaming ? Math.floor(t * 4 + c) % 3 === 0 : c === hit;
            ctx.fillStyle = on ? (tr.streaming ? C.ice : C.cobalt) : "rgba(56, 189, 248, 0.2)";
            ctx.fillRect(tx + 12 + c * (cw + 3), ay, cw, ah);
          }
        } else if (i === 1) {
          const bars = 4;
          const bw = (tW - 24 - (bars - 1) * 5) / bars;
          for (let b = 0; b < bars; b++) {
            const h2 = ah * (0.35 + 0.55 * Math.abs(Math.sin(t * 2.5 + b)));
            ctx.fillStyle = C.ok;
            ctx.fillRect(tx + 12 + b * (bw + 5), ay + ah - h2, bw, h2);
          }
        } else {
          ctx.strokeStyle = "rgba(149, 173, 199, 0.35)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tx + 12, ay + ah * 0.5);
          ctx.lineTo(tx + tW - 12, ay + ah * 0.5);
          ctx.stroke();
        }
      });
    } else {
      // Narrow phone: Stack 3 full-width horizontal cards cleanly!
      const startY = legY + 20;
      const gapY = 12;
      const cardH = (h - startY - 14 - gapY * 2) / 3;

      tiers.forEach((tr, i) => {
        const ty = startY + i * (cardH + gapY);
        rrect(ctx, pad, ty, innerW, cardH, 8);
        ctx.fillStyle = tr.locked ? "#0e1926" : C.panel;
        ctx.fill();
        ctx.strokeStyle = tr.streaming ? C.ice : tr.color;
        ctx.lineWidth = tr.streaming ? 1.8 : 1.2;
        ctx.stroke();

        ctx.fillStyle = C.text;
        ctx.font = fontSpec(13, 700, true);
        ctx.fillText(tr.title, pad + 12, ty + 22);

        ctx.fillStyle = tr.color;
        ctx.font = fontSpec(12, 600, false);
        ctx.fillText(fitText(ctx, tr.stat, innerW - 24), pad + 12, ty + 42);

        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(11, 400, false);
        ctx.fillText(fitText(ctx, tr.sub, innerW - 24), pad + 12, ty + 60);

        // Mini horizontal indicator bar along bottom of each stacked card
        const by = ty + cardH - 18;
        const bwFull = innerW - 24;
        if (tr.streaming || i === 0) {
          const cols = 10;
          const cw = (bwFull - (cols - 1) * 3) / cols;
          const hit = Math.floor(t * 5) % cols;
          for (let c = 0; c < cols; c++) {
            const on = tr.streaming ? Math.floor(t * 4 + c) % 3 === 0 : c === hit;
            ctx.fillStyle = on ? C.ice : "rgba(56, 189, 248, 0.2)";
            ctx.fillRect(pad + 12 + c * (cw + 3), by, cw, 8);
          }
        } else if (i === 1) {
          const p = 0.4 + 0.5 * Math.abs(Math.sin(t * 2.5));
          ctx.fillStyle = "rgba(52, 211, 153, 0.2)";
          ctx.fillRect(pad + 12, by, bwFull, 8);
          ctx.fillStyle = C.ok;
          ctx.fillRect(pad + 12, by, bwFull * p, 8);
        } else {
          ctx.strokeStyle = "rgba(149, 173, 199, 0.35)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(pad + 12, by + 4);
          ctx.lineTo(pad + 12 + bwFull, by + 4);
          ctx.stroke();
        }
      });
    }
  });

  /* =========================================================
     4B. PINNED RAM CONVERSATION ARCHIVE ANIMATION
     ========================================================= */
  const archiveState = { cycleStart: 0 };
  const archiveTriggerBtn = document.getElementById("archiveTriggerBtn");
  if (archiveTriggerBtn) {
    archiveTriggerBtn.addEventListener("click", () => {
      archiveState.cycleStart = performance.now() / 1000;
    });
  }

  registerCanvas("archiveCanvas", (ctx, w, h, t) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 28);

    const compact = w < 440;
    const pad = compact ? 12 : 18;
    const elapsed = archiveState.cycleStart > 0 ? performance.now() / 1000 - archiveState.cycleStart : t;
    const phase = (elapsed % 7.5) / 7.5;

    const gap = compact ? 28 : 44;
    const boxW = (w - pad * 2 - gap) / 2;
    const boxH = 86;
    const topY = 22;

    const gpuBox = { x: pad, y: topY, w: boxW, h: boxH };
    const ramBox = { x: pad + boxW + gap, y: topY, w: boxW, h: boxH };

    [
      { b: gpuBox, title: compact ? "RTX 3090" : "RTX 3090 VRAM", sub: compact ? "55 MB KV" : "Active INT8 KV (55.0 MB)", c: C.ok },
      { b: ramBox, title: compact ? "Pinned RAM" : "Pinned Host RAM", sub: "cudaHostAlloc", c: C.ice },
    ].forEach((n) => {
      rrect(ctx, n.b.x, n.b.y, n.b.w, n.b.h, 7);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = n.c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 13, 700, true);
      ctx.fillText(n.title, n.b.x + 10, n.b.y + 24);
      ctx.fillStyle = C.muted;
      ctx.font = fontSpec(11, 500, false);
      ctx.fillText(n.sub, n.b.x + 10, n.b.y + 42);
    });

    let slabX = gpuBox.x + 10;
    let statusText = "Ready: 265.6 tok/s · TTFT 0.215 s (4.2× faster)";
    let statusColor = C.ok;

    if (phase < 0.35) {
      const p = phase / 0.35;
      slabX = lerp(gpuBox.x + 10, ramBox.x + 10, p);
      statusText = "Parking 4,648 tokens (55.0 MB) to RAM · 60.4 ms";
      statusColor = C.warn;
      drawArrow(ctx, gpuBox.x + gpuBox.w + 3, topY + 43, ramBox.x - 3, topY + 43, C.warn, 2);
    } else if (phase < 0.5) {
      slabX = ramBox.x + 10;
      statusText = "Parked in pinned RAM · 0 bytes written to SSD";
      statusColor = C.ice;
    } else if (phase < 0.78) {
      const p = (phase - 0.5) / 0.28;
      slabX = lerp(ramBox.x + 10, gpuBox.x + 10, p);
      statusText = "Restore: 2.50 ms DMA + 8.5 ms draft (19.3 ms)";
      statusColor = C.ok;
      drawArrow(ctx, ramBox.x - 3, topY + 43, gpuBox.x + gpuBox.w + 3, topY + 43, C.ok, 2);
    }

    rrect(ctx, slabX, topY + 52, Math.max(54, boxW - 20), 22, 4);
    ctx.fillStyle = statusColor;
    ctx.fill();
    ctx.fillStyle = "#08121c";
    ctx.font = fontSpec(11, 700, false);
    ctx.fillText("4,648-tok KV", slabX + 8, topY + 67);

    ctx.fillStyle = statusColor;
    ctx.font = fontSpec(compact ? 11 : 12, 600, false);
    ctx.fillText(fitText(ctx, statusText, w - pad * 2), pad, topY + boxH + 28);

    const cmpY = topY + boxH + 54;
    const lblW = compact ? 88 : 112;
    const maxW = Math.max(80, w - pad * 2 - lblW - 6);

    ctx.fillStyle = C.muted;
    ctx.font = fontSpec(compact ? 11 : 12, 500, false);
    ctx.fillText(compact ? "Cold prefill" : "Cold re-prefill", pad, cmpY + 14);
    rrect(ctx, pad + lblW, cmpY + 2, maxW, 18, 4);
    ctx.fillStyle = "rgba(248, 113, 113, 0.55)";
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = fontSpec(11, 700, false);
    ctx.fillText("0.909 s", pad + lblW + 8, cmpY + 15);

    ctx.fillStyle = C.text;
    ctx.font = fontSpec(compact ? 11 : 12, 600, false);
    ctx.fillText("RAM archive", pad, cmpY + 44);
    const fastW = maxW * (0.215 / 0.909);
    rrect(ctx, pad + lblW, cmpY + 32, fastW, 18, 4);
    ctx.fillStyle = C.ok;
    ctx.fill();
    ctx.fillStyle = C.ok;
    ctx.font = fontSpec(11, 700, false);
    ctx.fillText("0.215 s (4.2×)", pad + lblW + fastW + 8, cmpY + 45);
  });

  /* =========================================================
     5. SPECULATIVE DECODING & THE 4x SAMPLING TRAP
     ========================================================= */
  const specState = { tab: "tree", method: "pastree", trapMode: "graph" };
  const specCaption = document.getElementById("specCaption");
  const specMethodGroup = document.getElementById("specMethodGroup");
  const specTrapGroup = document.getElementById("specTrapGroup");

  function updateSpecUI() {
    if (specMethodGroup && specTrapGroup) {
      specMethodGroup.classList.toggle("is-hidden", specState.tab !== "tree");
      specTrapGroup.classList.toggle("is-hidden", specState.tab !== "trap");
    }
    if (!specCaption) return;
    if (specState.tab === "tree") {
      if (specState.method === "plain") {
        specCaption.textContent =
          "Plain decode reads ~3B active weights from GDDR6X to produce 1 token per step (176.6 tok/s on FROST3.5, 172.3 tok/s on FROST4).";
      } else if (specState.method === "dflash") {
        specCaption.textContent =
          "DFlash-2 (212 MB) drafts a linear chain verified in one 35B pass, lifting FROST3.5 to 238.2 tok/s with bit-identical greedy output.";
      } else {
        specCaption.textContent =
          "PASTree-16 expands draft tokens into a 16-node probability tree verified in one target pass, lifting mean accepted tokens from tau = 3.10 to 3.43 (+10.6% greedy, +39.6% post-23K prefill).";
      }
    } else {
      specCaption.textContent =
        specState.trapMode === "graph"
          ? "Greedy (T = 0) and pure-temperature sampling (top_k = 0, top_p = 1.0, min_p = 0.0) run fused GPU Gumbel-max inside the CUDA graph at ~157 to 167 tok/s."
          : "Enabling top_p = 0.95 (or any top_k / min_p filter at T > 0) breaks the fast GPU Gumbel-max graph path on the Glimmer runner, dropping to serial mode (tau = 1, ~41 tok/s).";
    }
  }

  bindSegmented("[data-spec-tab]", "data-spec-tab", (val) => {
    specState.tab = val;
    updateSpecUI();
  });
  bindSegmented("[data-spec-method]", "data-spec-method", (val) => {
    specState.method = val;
    updateSpecUI();
  });
  bindSegmented("[data-trap-mode]", "data-trap-mode", (val) => {
    specState.trapMode = val;
    updateSpecUI();
  });

  registerCanvas("specCanvas", (ctx, w, h, t) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 34);

    const compact = w < 640;
    const pad = compact ? 12 : 26;

    if (specState.tab === "tree") {
      const sweep = (t * 0.45) % 1;
      const titleMap = {
        plain: compact ? "Plain decode · 1 tok/read · 176.6 tok/s" : "Plain single-token decode · 1 token per 3B weight read · 176.6 tok/s",
        dflash: compact ? "DFlash-2 chain · 238.2 tok/s" : "DFlash-2 linear drafting · 1 batched 3B weight read · 238.2 tok/s",
        pastree: compact ? "PASTree-16 tree · tau = 3.43" : "PASTree-16 probability tree · 16 nodes verified in 1 pass · tau = 3.43",
      };

      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 15, 700, true);
      ctx.fillText(titleMap[specState.method], pad, pad + 12);

      const rootX = pad + (compact ? 18 : 56);
      const rootY = h * 0.5;
      const stepX = (w - rootX - pad - (compact ? 22 : 44)) / (specState.method === "dflash" ? 4 : 3.2);
      const yScale = compact ? 0.85 : 1;

      let nodes = [];
      let edges = [];
      if (specState.method === "plain") {
        nodes = [
          { id: 0, x: rootX, y: rootY, accept: true, label: "t0" },
          { id: 1, x: rootX + stepX, y: rootY, accept: true, label: "t1" },
        ];
        edges = [[0, 1]];
      } else if (specState.method === "dflash") {
        nodes = [
          { id: 0, x: rootX, y: rootY, accept: true, label: "t0" },
          { id: 1, x: rootX + stepX, y: rootY, accept: true, label: "d1" },
          { id: 2, x: rootX + stepX * 2, y: rootY, accept: true, label: "d2" },
          { id: 3, x: rootX + stepX * 3, y: rootY, accept: true, label: "d3" },
          { id: 4, x: rootX + stepX * 4, y: rootY, accept: false, label: "d4" },
        ];
        edges = [[0, 1], [1, 2], [2, 3], [3, 4]];
      } else {
        nodes = [
          { id: 0, x: rootX, y: rootY, accept: true, label: "r" },
          { id: 1, x: rootX + stepX, y: rootY - 96 * yScale, accept: true, label: "1a" },
          { id: 2, x: rootX + stepX, y: rootY, accept: false, label: "1b" },
          { id: 3, x: rootX + stepX, y: rootY + 96 * yScale, accept: false, label: "1c" },
          { id: 4, x: rootX + stepX * 2, y: rootY - 122 * yScale, accept: false, label: "2a" },
          { id: 5, x: rootX + stepX * 2, y: rootY - 72 * yScale, accept: true, label: "2b" },
          { id: 6, x: rootX + stepX * 2, y: rootY - 24 * yScale, accept: false, label: "2c" },
          { id: 7, x: rootX + stepX * 2, y: rootY + 24 * yScale, accept: false, label: "2d" },
          { id: 8, x: rootX + stepX * 2, y: rootY + 72 * yScale, accept: false, label: "2e" },
          { id: 9, x: rootX + stepX * 2, y: rootY + 122 * yScale, accept: false, label: "2f" },
          { id: 10, x: rootX + stepX * 3, y: rootY - 132 * yScale, accept: false, label: "3a" },
          { id: 11, x: rootX + stepX * 3, y: rootY - 88 * yScale, accept: true, label: "3b" },
          { id: 12, x: rootX + stepX * 3, y: rootY - 46 * yScale, accept: false, label: "3c" },
          { id: 13, x: rootX + stepX * 3, y: rootY + 4 * yScale, accept: false, label: "3d" },
          { id: 14, x: rootX + stepX * 3, y: rootY + 56 * yScale, accept: false, label: "3e" },
          { id: 15, x: rootX + stepX * 3, y: rootY + 108 * yScale, accept: false, label: "3f" },
        ];
        edges = [
          [0, 1], [0, 2], [0, 3],
          [1, 4], [1, 5], [2, 6], [2, 7], [3, 8], [3, 9],
          [4, 10], [5, 11], [5, 12], [6, 13], [8, 14], [9, 15],
        ];
      }

      if (sweep >= 0.35 && sweep <= 0.8) {
        const sx = lerp(rootX - 18, w - pad, (sweep - 0.35) / 0.45);
        const grad = ctx.createLinearGradient(sx - 44, 0, sx + 10, 0);
        grad.addColorStop(0, "rgba(56, 189, 248, 0)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0.28)");
        ctx.fillStyle = grad;
        ctx.fillRect(sx - 44, pad + 26, 54, h - pad * 2 - 68);
        ctx.strokeStyle = C.ice;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, pad + 26);
        ctx.lineTo(sx, h - pad - 42);
        ctx.stroke();
      }

      const verified = sweep >= 0.65;
      edges.forEach(([a, b]) => {
        const na = nodes[a];
        const nb = nodes[b];
        const onAccepted = na.accept && nb.accept;
        ctx.strokeStyle = verified
          ? onAccepted ? C.ok : "rgba(149, 173, 199, 0.16)"
          : "rgba(77, 163, 255, 0.45)";
        ctx.lineWidth = verified && onAccepted ? 3 : 1.4;
        ctx.beginPath();
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
        ctx.stroke();
      });

      nodes.forEach((n) => {
        const r = compact ? 10 : 15;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = verified ? (n.accept ? C.ok : "#162436") : C.panelHi;
        ctx.fill();
        ctx.strokeStyle = verified
          ? n.accept ? "#d1fae5" : "rgba(149, 173, 199, 0.25)"
          : C.cobalt;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = verified && n.accept ? "#062016" : C.text;
        ctx.font = fontSpec(compact ? 9 : 11, 700, false);
        ctx.textAlign = "center";
        ctx.fillText(n.label, n.x, n.y + 3.5);
        ctx.textAlign = "left";
      });

      const phaseTxt =
        sweep < 0.35
          ? "1. Drafter proposes candidate tokens"
          : sweep < 0.65
            ? "2. Target 35B verifies all candidates in ONE weight read"
            : "3. Accepted path commits losslessly; pruned branches drop";
      ctx.fillStyle = verified ? C.ok : C.ice;
      ctx.font = fontSpec(compact ? 11 : 12, 600, false);
      ctx.fillText(fitText(ctx, phaseTxt, w - pad * 2), pad, h - 16);
    } else {
      // THE 4x SAMPLING TRAP CIRCUIT DIAGRAM
      const isGraph = specState.trapMode === "graph";
      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 15, 700, true);
      ctx.fillText(
        fitText(
          ctx,
          isGraph
            ? "CUDA Graph ACTIVE · GPU Gumbel-max · ~157 to 167 tok/s"
            : "CUDA Graph BROKEN · Serial fallback (tau = 1) · ~41 tok/s",
          w - pad * 2
        ),
        pad,
        pad + 12
      );

      if (!compact) {
        // Balanced 3-column desktop diagram
        const innerW = w - pad * 2;
        const col1W = innerW * 0.28;
        const col2W = innerW * 0.36;
        const gap = 46;
        const col3W = innerW - col1W - col2W - gap * 2;
        const midY = h * 0.52;
        const boxH = 104;

        const cfgX = pad;
        rrect(ctx, cfgX, midY - boxH / 2, col1W, boxH, 8);
        ctx.fillStyle = C.panel;
        ctx.fill();
        ctx.strokeStyle = isGraph ? C.ok : C.err;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = C.text;
        ctx.font = fontSpec(14, 700, true);
        ctx.fillText("Sampler Config", cfgX + 14, midY - 18);
        ctx.fillStyle = isGraph ? C.ok : C.err;
        ctx.font = fontSpec(13, 600, false);
        ctx.fillText(isGraph ? "top_k = 0 · top_p = 1.0" : "top_p = 0.95 (filtered)", cfgX + 14, midY + 6);
        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(12, 400, false);
        ctx.fillText(isGraph ? "min_p = 0.0 (pure temp)" : "Truncates 16-branch tree", cfgX + 14, midY + 28);

        const railX = cfgX + col1W + gap;
        const fastY = pad + 54;
        const slowY = h - 146;

        rrect(ctx, railX, fastY, col2W, boxH, 8);
        ctx.fillStyle = isGraph ? C.panelHi : "#0f1a27";
        ctx.fill();
        ctx.strokeStyle = isGraph ? C.ok : C.line;
        ctx.lineWidth = isGraph ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = isGraph ? C.ok : C.muted;
        ctx.font = fontSpec(14, 700, true);
        ctx.fillText("GPU Gumbel-max CUDA Graph", railX + 14, fastY + 28);
        ctx.fillStyle = isGraph ? C.text : C.muted;
        ctx.font = fontSpec(12, 500, false);
        ctx.fillText("PASTree-16 stays 100% active", railX + 14, fastY + 52);
        ctx.fillText("tau = 3.43 · ~157 to 167 tok/s", railX + 14, fastY + 74);

        rrect(ctx, railX, slowY, col2W, boxH, 8);
        ctx.fillStyle = !isGraph ? "rgba(248, 113, 113, 0.14)" : "#0f1a27";
        ctx.fill();
        ctx.strokeStyle = !isGraph ? C.err : C.line;
        ctx.lineWidth = !isGraph ? 2 : 1;
        ctx.stroke();
        ctx.fillStyle = !isGraph ? C.err : C.muted;
        ctx.font = fontSpec(14, 700, true);
        ctx.fillText("Serial Fallback Mode", railX + 14, slowY + 28);
        ctx.fillStyle = !isGraph ? C.text : C.muted;
        ctx.font = fontSpec(12, 500, false);
        ctx.fillText("Drafting silently disabled", railX + 14, slowY + 52);
        ctx.fillText("tau = 1.00 · ~41 tok/s (4× drop)", railX + 14, slowY + 74);

        const targetY = isGraph ? fastY + boxH / 2 : slowY + boxH / 2;
        drawArrow(ctx, cfgX + col1W + 2, midY, railX - 4, targetY, isGraph ? C.ok : C.err, 2.2);

        const speed = isGraph ? 1.8 : 0.42;
        const count = isGraph ? 5 : 2;
        for (let i = 0; i < count; i++) {
          const p = ((t * speed + i / count) % 1 + 1) % 1;
          drawPacket(
            ctx,
            lerp(cfgX + col1W + 4, railX - 6, p),
            lerp(midY, targetY, p),
            4,
            isGraph ? C.ok : C.err
          );
        }

        // Balanced Throughput Gauge showing Graph vs Active bar side by side
        const meterX = railX + col2W + gap;
        const meterY = fastY;
        const meterH = slowY + boxH - fastY;
        rrect(ctx, meterX, meterY, col3W, meterH, 8);
        ctx.fillStyle = C.panel;
        ctx.fill();
        ctx.strokeStyle = C.lineStrong;
        ctx.stroke();

        ctx.fillStyle = C.text;
        ctx.font = fontSpec(13, 700, true);
        ctx.fillText("Throughput", meterX + 14, meterY + 24);

        const chartBottom = meterY + meterH - 38;
        const maxBarH = meterH - 88;
        const bw = Math.min(54, (col3W - 44) / 2);
        const b1X = meterX + (col3W - bw * 2 - 18) / 2;
        const b2X = b1X + bw + 18;

        // Reference Graph bar (167)
        const hGraph = maxBarH * 0.95;
        rrect(ctx, b1X, chartBottom - hGraph, bw, hGraph, 4);
        ctx.fillStyle = isGraph ? C.ok : "rgba(52, 211, 153, 0.2)";
        ctx.fill();
        ctx.fillStyle = isGraph ? C.ok : C.muted;
        ctx.font = fontSpec(11, 700, false);
        ctx.textAlign = "center";
        ctx.fillText("167", b1X + bw / 2, chartBottom - hGraph - 6);
        ctx.fillText("Graph", b1X + bw / 2, chartBottom + 16);

        // Serial bar (41)
        const hSerial = maxBarH * (41 / 167) * 0.95;
        rrect(ctx, b2X, chartBottom - hSerial, bw, hSerial, 4);
        ctx.fillStyle = !isGraph ? C.err : "rgba(248, 113, 113, 0.22)";
        ctx.fill();
        ctx.fillStyle = !isGraph ? C.err : C.muted;
        ctx.fillText("41", b2X + bw / 2, chartBottom - hSerial - 6);
        ctx.fillText("Serial", b2X + bw / 2, chartBottom + 16);
        ctx.textAlign = "left";

        drawArrow(ctx, railX + col2W + 2, targetY, meterX - 4, targetY, isGraph ? C.ok : C.err, 1.8);
      } else {
        // Narrow phone: 3 crisp stacked vertical cards
        const innerW = w - pad * 2;
        const cards = [
          {
            title: "1. Sampler Config",
            line1: isGraph ? "top_k = 0 · top_p = 1.0 · min_p = 0.0" : "top_p = 0.95 (filtered sampling)",
            c: isGraph ? C.ok : C.err,
          },
          {
            title: isGraph ? "2. GPU Gumbel-max CUDA Graph" : "2. Serial Fallback (Graph Broken)",
            line1: isGraph ? "PASTree-16 active · tau = 3.43" : "Drafting disabled · tau = 1.00",
            c: isGraph ? C.ok : C.err,
          },
          {
            title: "3. Measured Throughput",
            line1: isGraph ? "~157 to 167 tok/s (Full speed)" : "~41 tok/s (4× throughput cliff)",
            c: isGraph ? C.ok : C.err,
          },
        ];
        const startY = pad + 32;
        const gapY = 18;
        const ch = (h - startY - 16 - gapY * 2) / 3;

        cards.forEach((cd, i) => {
          const cy = startY + i * (ch + gapY);
          rrect(ctx, pad, cy, innerW, ch, 8);
          ctx.fillStyle = C.panel;
          ctx.fill();
          ctx.strokeStyle = cd.c;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = C.text;
          ctx.font = fontSpec(13, 700, true);
          ctx.fillText(cd.title, pad + 12, cy + 24);
          ctx.fillStyle = cd.c;
          ctx.font = fontSpec(12, 600, false);
          ctx.fillText(cd.line1, pad + 12, cy + 46);

          if (i === 2) {
            const barW = innerW - 24;
            const ratio = isGraph ? 0.92 : 0.24;
            rrect(ctx, pad + 12, cy + ch - 22, barW, 10, 4);
            ctx.fillStyle = "rgba(148, 184, 224, 0.16)";
            ctx.fill();
            rrect(ctx, pad + 12, cy + ch - 22, barW * ratio, 10, 4);
            ctx.fillStyle = cd.c;
            ctx.fill();
          }
          if (i < 2) {
            drawArrow(ctx, w / 2, cy + ch + 1, w / 2, cy + ch + gapY - 2, cd.c, 1.8);
          }
        });
      }
    }
  });

  /* =========================================================
     6A. CONCURRENCY CROSSOVER (Worked Example 3)
     ========================================================= */
  const batchMetrics = {
    4: {
      p1Off: { wall: 4.62, ttft: 3.59, tps: 166.3, free: 5260 },
      p1On: { wall: 4.68, ttft: 3.45, tps: 164.2, free: 290 },
      p16Off: { wall: 6.15, ttft: 1.59, tps: 124.9, free: 7334 },
      p16On: { wall: 5.62, ttft: 1.06, tps: 136.7, free: 1322 },
      p8On: { wall: 5.61, ttft: 1.05, tps: 137.0, free: 1328 },
    },
    8: {
      p1Off: { wall: 9.16, ttft: 7.88, tps: 167.7, free: 5260 },
      p1On: { wall: 8.65, ttft: 7.29, tps: 177.6, free: 290 },
      p16Off: { wall: 8.17, ttft: 3.18, tps: 188.0, free: 7334 },
      p16On: { wall: 7.10, ttft: 2.11, tps: 216.4, free: 1322 },
      p8On: { wall: 7.08, ttft: 2.09, tps: 216.8, free: 1328 },
    },
    16: {
      p1Off: { wall: 18.38, ttft: 16.65, tps: 167.2, free: 5260 },
      p1On: { wall: 17.19, ttft: 15.63, tps: 178.7, free: 290 },
      p16Off: { wall: 12.17, ttft: 6.40, tps: 252.5, free: 7334 },
      p16On: { wall: 10.04, ttft: 4.27, tps: 306.1, free: 1322 },
      p8On: { wall: 13.89, ttft: 8.88, tps: 221.1, free: 1328 },
    },
  };

  const batchState = { n: 16, fastPrefill: true, startT: performance.now() / 1000 };
  const batchCaption = document.getElementById("batchCaption");

  function updateBatchCaption() {
    if (!batchCaption) return;
    const m = batchMetrics[batchState.n];
    const p1 = batchState.fastPrefill ? m.p1On : m.p1Off;
    const p16 = batchState.fastPrefill ? m.p16On : m.p16Off;
    if (batchState.n === 4) {
      batchCaption.textContent = `At N = 4, single-slot PASTree-16 wins (${m.p1Off.wall} s vs ${p16.wall} s) because 16 draft nodes fill Tensor Cores better than 4 real users.${batchState.fastPrefill ? " Note: stacking --fast-prefill on p1 breaches the 512 MB VRAM floor (290 MB free)." : ""}`;
    } else if (batchState.n === 8) {
      batchCaption.textContent = `Crossover passed at N = 8: paged batching overtakes tree speculation (${p16.wall} s vs ${p1.wall} s) and cuts p95 TTFT from ${p1.ttft} s down to ${p16.ttft} s.`;
    } else {
      batchCaption.textContent = batchState.fastPrefill
        ? `At N = 16, p16 with --fast-prefill cuts wall time 1.83× (18.38 s to 10.04 s), cuts p95 TTFT 3.9× (16.65 s to 4.27 s), and hits 306.1 tok/s with 1,322 MB free VRAM.`
        : `At N = 16 with --fast-prefill off, p16 still beats p1 (12.17 s vs 18.38 s, 252.5 tok/s) while keeping 7,334 MB of free VRAM (~6.0 GB saved without fast-prefill workspace).`;
    }
  }

  bindSegmented("[data-batch-n]", "data-batch-n", (val) => {
    batchState.n = Number(val);
    batchState.startT = performance.now() / 1000;
    updateBatchCaption();
  });

  const fastPrefillToggle = document.getElementById("fastPrefillToggle");
  if (fastPrefillToggle) {
    fastPrefillToggle.addEventListener("change", () => {
      batchState.fastPrefill = fastPrefillToggle.checked;
      batchState.startT = performance.now() / 1000;
      updateBatchCaption();
    });
  }

  registerCanvas("batchCanvas", (ctx, w, h) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 36);

    const m = batchMetrics[batchState.n];
    const p1 = batchState.fastPrefill ? m.p1On : m.p1Off;
    const p16 = batchState.fastPrefill ? m.p16On : m.p16Off;
    const maxWall = Math.max(p1.wall, p16.wall);

    const elapsed = performance.now() / 1000 - batchState.startT;
    const simSec = reduceMotion ? maxWall * 0.85 : ((elapsed % 7.5) / 6.2) * maxWall;
    const clampedSec = Math.min(maxWall, simSec);

    const compact = w < 660;
    const pad = compact ? 12 : 26;
    const innerW = w - pad * 2;
    const laneH = (h - pad * 2 - 66) / 2;

    function drawRaceLane(y, title, shortTitle, stats, isPaged) {
      const winner = isPaged ? p16.wall < p1.wall : p1.wall < p16.wall;
      const vramFail = stats.free < 512;
      rrect(ctx, pad, y, innerW, laneH, 8);
      ctx.fillStyle = C.panel;
      ctx.fill();
      ctx.strokeStyle = vramFail ? C.err : winner ? C.ok : C.lineStrong;
      ctx.lineWidth = vramFail || winner ? 1.8 : 1.2;
      ctx.stroke();

      const lx = pad + 12;
      const statLine = `${stats.wall.toFixed(2)} s wall · ${stats.ttft.toFixed(2)} s p95 · ${stats.tps.toFixed(1)} tok/s`;

      ctx.fillStyle = C.text;
      ctx.font = fontSpec(compact ? 12 : 14, 700, true);
      ctx.fillText(compact ? shortTitle : title, lx, y + 22);

      if (!compact) {
        ctx.textAlign = "right";
        ctx.fillStyle = vramFail ? C.err : winner ? C.ok : C.muted;
        ctx.font = fontSpec(12, 700, false);
        ctx.fillText(statLine, w - pad - 14, y + 22);
        ctx.textAlign = "left";
      } else {
        ctx.fillStyle = vramFail ? C.err : winner ? C.ok : C.muted;
        ctx.font = fontSpec(11, 700, false);
        ctx.fillText(statLine, lx, y + 39);
      }

      const reqCount = batchState.n;
      const gridY = y + (compact ? 48 : 38);
      const gridH = laneH - (compact ? 76 : 72);
      const rowGap = reqCount === 16 ? 2 : 4;
      const rowH = Math.max(3, (gridH - (reqCount - 1) * rowGap) / reqCount);
      const trackX = lx;
      const trackW = innerW - 24;

      for (let i = 0; i < reqCount; i++) {
        const ry = gridY + i * (rowH + rowGap);
        ctx.fillStyle = "rgba(148, 184, 224, 0.1)";
        ctx.fillRect(trackX, ry, trackW, rowH);

        let prog = 0;
        if (isPaged) {
          prog = Math.min(1, clampedSec / stats.wall);
        } else {
          const perReq = stats.wall / reqCount;
          const start = i * perReq;
          if (clampedSec > start) prog = Math.min(1, (clampedSec - start) / perReq);
        }

        if (prog > 0) {
          ctx.fillStyle = vramFail ? C.err : isPaged ? C.ok : C.ice;
          ctx.fillRect(trackX, ry, trackW * prog, rowH);
        }
      }

      ctx.fillStyle = vramFail ? C.err : C.muted;
      ctx.font = fontSpec(11, vramFail ? 700 : 500, false);
      const foot = vramFail
        ? compact
          ? `Free VRAM: ${stats.free} MB (FAIL < 512 MB floor)`
          : `Free VRAM: ${stats.free} MB (FAILS 512 MB safety floor due to DFlash-2 + ~6.0 GB fast-prefill workspace)`
        : `Min free VRAM: ${stats.free.toLocaleString()} MB (${winner ? "Fastest for N = " + batchState.n : "Safe headroom"})`;
      ctx.fillText(fitText(ctx, foot, innerW - 24), lx, y + laneH - 10);
    }

    drawRaceLane(
      pad,
      `Single-slot p1 PASTree-16 (${batchState.fastPrefill ? "fast-prefill ON" : "fast-prefill OFF"})`,
      `p1 PASTree-16 (${batchState.fastPrefill ? "fast-pp ON" : "fast-pp OFF"})`,
      p1,
      false
    );
    drawRaceLane(
      pad + laneH + 14,
      `Paged continuous batching p16 (${batchState.fastPrefill ? "fast-prefill ON" : "fast-prefill OFF"})`,
      `p16 Paged batch (${batchState.fastPrefill ? "fast-pp ON" : "fast-pp OFF"})`,
      p16,
      true
    );

    const clockY = h - 28;
    ctx.fillStyle = C.muted;
    ctx.font = fontSpec(compact ? 11 : 12, 600, false);
    const clkTxt = compact
      ? `Clock: ${clampedSec.toFixed(1)} s / ${maxWall.toFixed(1)} s`
      : `Simulated wall clock: ${clampedSec.toFixed(2)} s / ${maxWall.toFixed(2)} s`;
    ctx.fillText(clkTxt, pad, clockY + 10);

    const barX = pad + (compact ? 124 : 245);
    const barW = Math.max(60, w - barX - pad);
    rrect(ctx, barX, clockY + 1, barW, 10, 4);
    ctx.fillStyle = "rgba(148, 184, 224, 0.16)";
    ctx.fill();
    rrect(ctx, barX, clockY + 1, barW * (clampedSec / maxWall), 10, 4);
    ctx.fillStyle = C.cobalt;
    ctx.fill();
  });

  /* =========================================================
     7. HOST-SIDE DISCIPLINE: CPU CORE PARTITIONING
     ========================================================= */
  const hostState = { mode: "partitioned" };
  const hostReadout = document.getElementById("hostReadout");
  const hostCaption = document.getElementById("hostCaption");

  bindSegmented("[data-host-mode]", "data-host-mode", (val) => {
    hostState.mode = val;
    if (hostReadout) {
      hostReadout.textContent =
        val === "partitioned"
          ? "Host wait: 1.4 ms · Decode: 263 tok/s (+81%) · Prefill: 2,930 tok/s (+92%)"
          : "Host wait: 2,743 ms · Decode: 145 tok/s · Prefill: 1,524 tok/s";
    }
    if (hostCaption) {
      hostCaption.textContent =
        val === "partitioned"
          ? "Isolating worker thread pools (tokenization, RAM N-gram lookups, CPU vision, HTTP) collapses host wait from 2,743 ms down to 1.4 ms per request."
          : "Without core separation, two inference services fight over the same physical cores and L3 caches, injecting 2,743 ms of scheduling wait per request.";
    }
  });

  registerCanvas("hostCanvas", (ctx, w, h, t) => {
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h, 34);

    const part = hostState.mode === "partitioned";
    const compact = w < 640;
    const pad = compact ? 12 : 26;
    const innerW = w - pad * 2;

    ctx.fillStyle = C.text;
    ctx.font = fontSpec(compact ? 12 : 15, 700, true);
    ctx.fillText(
      part
        ? compact ? "Auto-Partitioned CPU Cores (Isolated)" : "Tundra v0.3.0 Auto-Partitioned CPU Cores (Non-overlapping cpusets)"
        : compact ? "Shared CPU Cores (Worker Contention)" : "Unpartitioned Linux Host (Two workers contending on shared cores)",
      pad,
      pad + 12
    );

    const coreTop = pad + 30;
    const cols = compact ? 4 : 8;
    const rows = compact ? 4 : 2;
    const gap = compact ? 6 : 8;
    const cw = (innerW - (cols - 1) * gap) / cols;
    const ch = compact ? 44 : 58;

    for (let i = 0; i < 16; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = pad + col * (cw + gap);
      const cy = coreTop + row * (ch + gap);

      const isSetA = compact ? row < 2 : col < 4;
      let fill = C.panel;
      let border = C.lineStrong;
      let label = compact ? `C${i}` : `Core ${i}`;
      let tag = "";

      if (part) {
        border = isSetA ? C.ice : C.ok;
        fill = isSetA ? "rgba(56, 189, 248, 0.14)" : "rgba(52, 211, 153, 0.14)";
        tag = isSetA ? (compact ? "Wrk A" : "Worker A") : (compact ? "Wrk B" : "Worker B");
      } else {
        const clash = Math.sin(t * 6 + i * 1.7) > 0.1;
        border = clash ? C.err : C.warn;
        fill = clash ? "rgba(248, 113, 113, 0.18)" : "rgba(251, 191, 36, 0.12)";
        tag = clash ? "Clash" : "Wait";
      }

      rrect(ctx, cx, cy, cw, ch, 6);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = C.text;
      ctx.font = fontSpec(11, 700, true);
      ctx.fillText(label, cx + 7, cy + 17);

      ctx.fillStyle = part ? (isSetA ? C.ice : C.ok) : C.err;
      ctx.font = fontSpec(10, 600, false);
      ctx.fillText(tag, cx + 7, cy + 31);

      const pulse = 0.25 + 0.7 * Math.abs(Math.sin(t * (part ? 4.5 : 1.8) + i * 0.6));
      ctx.fillStyle = border;
      ctx.fillRect(cx + 7, cy + ch - 7, (cw - 14) * pulse, 3);
    }

    const metY = coreTop + rows * (ch + gap) + 18;
    const metH = Math.max(76, h - metY - 14);
    const metrics = [
      {
        label: compact ? "Host wait" : "Host scheduling wait",
        val: part ? "1.4 ms" : "2,743 ms",
        delta: part ? "1,959× lower" : "Thread stalls",
        c: part ? C.ok : C.err,
      },
      {
        label: compact ? "Decode" : "Worker decode speed",
        val: part ? "263 tok/s" : "145 tok/s",
        delta: part ? "+81% gain" : "Cache thrash",
        c: part ? C.ice : C.warn,
      },
      {
        label: compact ? "Prefill" : "Worker prefill speed",
        val: part ? "2,930 tok/s" : "1,524 tok/s",
        delta: part ? "+92% gain" : "Contended",
        c: part ? C.cobalt : C.warn,
      },
    ];

    if (!compact) {
      const mGap = 14;
      const mw = (innerW - mGap * 2) / 3;
      metrics.forEach((m, idx) => {
        const mx = pad + idx * (mw + mGap);
        rrect(ctx, mx, metY, mw, metH, 7);
        ctx.fillStyle = C.panel;
        ctx.fill();
        ctx.strokeStyle = m.c;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(12, 500, false);
        ctx.fillText(m.label, mx + 12, metY + 22);
        ctx.fillStyle = m.c;
        ctx.font = fontSpec(20, 700, true);
        ctx.fillText(m.val, mx + 12, metY + 48);
        ctx.fillStyle = C.text;
        ctx.font = fontSpec(11, 500, false);
        ctx.fillText(m.delta, mx + 12, metY + metH - 12);
      });
    } else {
      // Narrow phone: 3 compact rows so nothing clips
      const gapY = 8;
      const rowH = (metH - gapY * 2) / 3;
      metrics.forEach((m, idx) => {
        const ry = metY + idx * (rowH + gapY);
        rrect(ctx, pad, ry, innerW, rowH, 6);
        ctx.fillStyle = C.panel;
        ctx.fill();
        ctx.strokeStyle = m.c;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = C.muted;
        ctx.font = fontSpec(11, 500, false);
        ctx.fillText(m.label, pad + 10, ry + rowH * 0.62);

        ctx.textAlign = "right";
        ctx.fillStyle = m.c;
        ctx.font = fontSpec(13, 700, true);
        ctx.fillText(`${m.val} · ${m.delta}`, pad + innerW - 10, ry + rowH * 0.62);
        ctx.textAlign = "left";
      });
    }
  });

  /* =========================================================
     Master Animation Loop
     ========================================================= */
  let lastDraw = 0;
  function frame(now) {
    const t = reduceMotion ? 1.2 : now / 1000;
    if (!reduceMotion || now - lastDraw > 120) {
      lastDraw = now;
      for (const c of canvasRegistry) {
        const rect = c.el.getBoundingClientRect();
        if (rect.bottom < -300 || rect.top > window.innerHeight + 300) continue;
        c.ctx.save();
        c.ctx.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
        c.drawFn(c.ctx, c.w, c.h, t);
        c.ctx.restore();
      }
    }
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
})();
