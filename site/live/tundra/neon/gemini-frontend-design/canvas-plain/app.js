(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* =========================================================================
     Header scroll state + mobile navigation toggle
     ========================================================================= */
  const header = document.getElementById("site-header");
  const navToggle = document.getElementById("nav-toggle");
  const mobileNav = document.getElementById("mobile-nav");
  const navLinks = Array.from(document.querySelectorAll(".site-nav a"));

  const updateHeaderScroll = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 18);
  };
  updateHeaderScroll();
  window.addEventListener("scroll", updateHeaderScroll, { passive: true });

  if (navToggle && mobileNav) {
    navToggle.addEventListener("click", () => {
      const open = navToggle.getAttribute("aria-expanded") === "true";
      navToggle.setAttribute("aria-expanded", String(!open));
      mobileNav.hidden = open;
    });
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navToggle.setAttribute("aria-expanded", "false");
        mobileNav.hidden = true;
      });
    });
  }

  // Highlight active section in desktop nav
  const sectionIds = ["silicon", "frost", "fidelity", "memory", "speculation", "batching", "host"];
  const sectionEls = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
  if ("IntersectionObserver" in window && sectionEls.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((a) => {
              a.classList.toggle("is-current", a.getAttribute("href") === `#${id}`);
            });
          }
        });
      },
      { rootMargin: "-25% 0px -65% 0px" }
    );
    sectionEls.forEach((el) => observer.observe(el));
  }

  /* =========================================================================
     Helper for connected segmented controls
     ========================================================================= */
  function bindSegmented(selector, attr, onChange) {
    const buttons = Array.from(document.querySelectorAll(selector));
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const value = btn.getAttribute(attr);
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        onChange(value);
      });
    });
  }

  /* =========================================================================
     Hero Interactive Silicon Architecture Canvas
     ========================================================================= */
  const heroCanvas = document.getElementById("hero-silicon-canvas");
  const heroTitle = document.getElementById("hero-readout-title");
  const heroDetail = document.getElementById("hero-readout-detail");
  const heroJump = document.getElementById("hero-stage-jump");

  const heroConstraints = {
    silicon: {
      title: "Ampere sm_86 register and integer Tensor Core alignment",
      detail:
        "82 Streaming Multiprocessors and a 65,536-register file per SM demand kernels at or below 64 registers per thread with zero spills, feeding native K32 INT8 Tensor Cores directly from shared memory.",
      href: "#silicon",
      jumpLabel: "Inspect silicon pipeline",
      activeNodes: ["sm", "vram"],
      flowColor: "#4DA3FF"
    },
    memory: {
      title: "24 GB GDDR6X packing plus zero-SSD pinned-RAM hierarchy",
      detail:
        "All 10,240 routed experts stay on GPU inside 24,122 MB usable VRAM (keeping >= 512 MB free), while the 10.73 GB N-gram table lives in host RAM and mmproj-F16 vision runs on CPU threads.",
      href: "#memory",
      jumpLabel: "Open 24 GB packing budget",
      activeNodes: ["vram", "pcie", "ram", "cpu"],
      flowColor: "#34D399"
    },
    fidelity: {
      title: "Dual-bank learned codebooks and asymmetric down-projection precision",
      detail:
        "Every 128-weight FROST block uses its FP16 scale sign bit to select between two codebook banks. FROST4 cuts strong token flips 25% vs UD-IQ4_XS; FROST3.5 protects the residual stream at ~4.04 bpw.",
      href: "#fidelity",
      jumpLabel: "Compare quantization fidelity",
      activeNodes: ["vram", "sm"],
      flowColor: "#60A5FA"
    },
    concurrency: {
      title: "Memory-bandwidth speculation vs. compute-bound continuous batching",
      detail:
        "At batch = 1 to 4, DFlash-2 and PASTree-16 fill idle Tensor Cores (up to 238.2 tok/s on FROST3.5). At N = 8 to 16 simultaneous users, paged Q8 batching plus fast-prefill hits 306.1 tok/s.",
      href: "#batching",
      jumpLabel: "Explore concurrency crossover",
      activeNodes: ["sm", "vram", "cpu"],
      flowColor: "#38BDF8"
    }
  };

  let activeConstraint = "silicon";
  let animPhase = 0;

  function drawHeroCanvas() {
    if (!heroCanvas) return;
    const ctx = heroCanvas.getContext("2d");
    if (!ctx) return;

    const W = heroCanvas.width;
    const H = heroCanvas.height;
    const cfg = heroConstraints[activeConstraint];

    ctx.clearRect(0, 0, W, H);

    // Subtle wafer grid
    ctx.strokeStyle = "rgba(77, 163, 255, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 28; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 24; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const boxes = [
      {
        id: "vram",
        x: 24,
        y: 30,
        w: 274,
        h: 236,
        title: "GDDR6X VRAM (24 GB)",
        sub: "~936 GB/s · 24,122 MB",
        lines: ["10,240 routed experts", "Shared Q8_0 dense layers", "Active INT8 KV + DFlash-2"]
      },
      {
        id: "sm",
        x: 344,
        y: 30,
        w: 294,
        h: 236,
        title: "Ampere sm_86 Compute",
        sub: "82 SMs · 65,536 regs / SM",
        lines: ["Shared-mem FROST decode", "K32 INT8 Tensor Cores", "<= 64 regs/thread · 0 spills"]
      },
      {
        id: "pcie",
        x: 678,
        y: 95,
        w: 122,
        h: 106,
        title: "PCIe DMA",
        sub: "2.50 ms H2D",
        lines: ["Pinned KV", "0 SSD spill"]
      },
      {
        id: "ram",
        x: 840,
        y: 30,
        w: 256,
        h: 110,
        title: "Pinned Host RAM",
        sub: "--ple-io ram · pinned",
        lines: ["10.73 GB N-gram + KV archive"]
      },
      {
        id: "cpu",
        x: 840,
        y: 156,
        w: 256,
        h: 110,
        title: "Partitioned Host CPU",
        sub: "Non-overlapping cpuset",
        lines: ["tundra-vision (0 MB VRAM)"]
      }
    ];

    // Draw connecting buses first
    const links = [
      { from: [298, 128], to: [344, 128], active: cfg.activeNodes.includes("vram") && cfg.activeNodes.includes("sm") },
      { from: [298, 174], to: [344, 174], active: cfg.activeNodes.includes("vram") && cfg.activeNodes.includes("sm"), reverse: true },
      { from: [638, 148], to: [678, 148], active: cfg.activeNodes.includes("pcie") || cfg.activeNodes.includes("ram") },
      { from: [800, 130], to: [840, 86], active: cfg.activeNodes.includes("ram") },
      { from: [800, 166], to: [840, 210], active: cfg.activeNodes.includes("cpu") }
    ];

    links.forEach((lnk) => {
      ctx.beginPath();
      ctx.moveTo(lnk.from[0], lnk.from[1]);
      ctx.lineTo(lnk.to[0], lnk.to[1]);
      ctx.strokeStyle = lnk.active ? cfg.flowColor : "#274160";
      ctx.lineWidth = lnk.active ? 2.5 : 1.5;
      ctx.stroke();

      if (lnk.active) {
        const count = 3;
        for (let i = 0; i < count; i++) {
          let t = (animPhase + i / count) % 1;
          if (lnk.reverse) t = 1 - t;
          const px = lnk.from[0] + (lnk.to[0] - lnk.from[0]) * t;
          const py = lnk.from[1] + (lnk.to[1] - lnk.from[1]) * t;
          ctx.beginPath();
          ctx.arc(px, py, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = "#F0F6FC";
          ctx.fill();
        }
      }
    });

    // Draw nodes
    boxes.forEach((b) => {
      const isLit = cfg.activeNodes.includes(b.id);
      ctx.save();
      ctx.fillStyle = isLit ? "#122640" : "#0D1C30";
      ctx.strokeStyle = isLit ? cfg.flowColor : "#243A56";
      ctx.lineWidth = isLit ? 2 : 1.25;

      // Rounded rect
      const r = 8;
      ctx.beginPath();
      ctx.moveTo(b.x + r, b.y);
      ctx.lineTo(b.x + b.w - r, b.y);
      ctx.quadraticCurveTo(b.x + b.w, b.y, b.x + b.w, b.y + r);
      ctx.lineTo(b.x + b.w, b.y + b.h - r);
      ctx.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w - r, b.y + b.h);
      ctx.lineTo(b.x + r, b.y + b.h);
      ctx.quadraticCurveTo(b.x, b.y + b.h, b.x, b.y + b.h - r);
      ctx.lineTo(b.x, b.y + r);
      ctx.quadraticCurveTo(b.x, b.y, b.x + r, b.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Header text
      ctx.fillStyle = isLit ? "#F0F6FC" : "#B5C7DC";
      ctx.font = '600 15px "IBM Plex Sans", "Noto Sans", sans-serif';
      ctx.fillText(b.title, b.x + 16, b.y + 30);

      ctx.fillStyle = isLit ? cfg.flowColor : "#7D95B2";
      ctx.font = '500 14px "IBM Plex Mono", "Noto Sans Mono", monospace';
      ctx.fillText(b.sub, b.x + 16, b.y + 52);

      // Mini SM matrix inside the sm_86 box
      if (b.id === "sm") {
        const cols = 10;
        const rows = 4;
        const startX = b.x + 16;
        const startY = b.y + 70;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const idx = row * cols + col;
            const pulse = isLit ? 0.45 + 0.55 * Math.sin(animPhase * Math.PI * 2 + idx * 0.35) : 0.2;
            ctx.fillStyle = isLit
              ? `rgba(77, 163, 255, ${(0.22 + pulse * 0.52).toFixed(2)})`
              : "rgba(93, 115, 142, 0.24)";
            ctx.fillRect(startX + col * 26, startY + row * 19, 21, 14);
          }
        }
        ctx.fillStyle = "#C6D6E8";
        ctx.font = '400 14px "IBM Plex Sans", "Noto Sans", sans-serif';
        b.lines.forEach((line, idx) => {
          ctx.fillText(line, b.x + 16, b.y + 174 + idx * 24);
        });
      } else {
        ctx.fillStyle = "#C6D6E8";
        ctx.font = '400 14px "IBM Plex Sans", "Noto Sans", sans-serif';
        b.lines.forEach((line, idx) => {
          ctx.fillText(line, b.x + 16, b.y + 84 + idx * 28);
        });
      }
      ctx.restore();
    });
  }

  function tickHero() {
    if (!prefersReducedMotion) {
      animPhase = (animPhase + 0.008) % 1;
      drawHeroCanvas();
      requestAnimationFrame(tickHero);
    } else {
      animPhase = 0.35;
      drawHeroCanvas();
    }
  }

  bindSegmented("[data-constraint]", "data-constraint", (val) => {
    activeConstraint = val;
    const cfg = heroConstraints[val];
    if (heroTitle) heroTitle.textContent = cfg.title;
    if (heroDetail) heroDetail.textContent = cfg.detail;
    if (heroJump) {
      heroJump.setAttribute("href", cfg.href);
      heroJump.textContent = cfg.jumpLabel;
    }
    drawHeroCanvas();
  });

  tickHero();

  /* =========================================================================
     Section 1: SM86 Execution Pipeline Comparator
     ========================================================================= */
  let activeKernel = "frost";
  let activePhase = "prefill";

  function renderSiliconPipeline() {
    const isFrost = activeKernel === "frost";
    const isPrefill = activePhase === "prefill";

    const vramPayload = document.getElementById("svg-vram-payload");
    const vramSub = document.getElementById("svg-vram-sub");
    const decodeBox = document.getElementById("svg-decode-box");
    const decodeTitle = document.getElementById("svg-decode-title");
    const decodeSub = document.getElementById("svg-decode-sub");
    const regFill = document.getElementById("svg-reg-fill");
    const regLabel = document.getElementById("svg-reg-label");
    const regOcc = document.getElementById("svg-reg-occ");

    const arrowInt8 = document.getElementById("svg-arrow-int8");
    const arrowFp16 = document.getElementById("svg-arrow-fp16");
    const int8Box = document.getElementById("svg-int8-box");
    const int8Status = document.getElementById("svg-int8-status");
    const int8Detail = document.getElementById("svg-int8-detail");
    const fp16Box = document.getElementById("svg-fp16-box");
    const fp16Title = document.getElementById("svg-fp16-title");
    const fp16Status = document.getElementById("svg-fp16-status");
    const fp16Detail = document.getElementById("svg-fp16-detail");

    const arrowOutTop = document.getElementById("svg-arrow-out-top");
    const arrowOutBot = document.getElementById("svg-arrow-out-bot");
    const reuseBox = document.getElementById("svg-reuse-box");
    const reuseTitle = document.getElementById("svg-reuse-title");
    const reuseMetric = document.getElementById("svg-reuse-metric");
    const reuseLine1 = document.getElementById("svg-reuse-line1");
    const reuseLine2 = document.getElementById("svg-reuse-line2");
    const reuseFoot = document.getElementById("svg-reuse-foot");
    const notes = document.getElementById("pipeline-notes");

    if (!vramPayload) return;

    if (isFrost) {
      vramPayload.textContent = "Packed codebooks";
      vramSub.textContent = "60 B or 74 B blocks";
      decodeBox.setAttribute("stroke", "#4DA3FF");
      decodeTitle.textContent = "On-chip shared memory";
      decodeSub.textContent = "Direct codebook table decode";

      regFill.setAttribute("width", "144");
      regFill.setAttribute("fill", "#34D399");
      regLabel.textContent = "<= 64 regs · 0 spills";
      regLabel.setAttribute("fill", "#34D399");
      regOcc.textContent = "Full warp residency (65,536/SM)";

      arrowInt8.setAttribute("stroke", "#4DA3FF");
      arrowInt8.setAttribute("stroke-width", "2.5");
      arrowInt8.removeAttribute("stroke-dasharray");
      arrowInt8.setAttribute("marker-end", "url(#arrow-blue)");

      arrowFp16.setAttribute("stroke", "#5D738E");
      arrowFp16.setAttribute("stroke-width", "1.5");
      arrowFp16.setAttribute("stroke-dasharray", "5 4");
      arrowFp16.setAttribute("marker-end", "url(#arrow-muted)");

      int8Box.setAttribute("fill", "#0F2847");
      int8Box.setAttribute("stroke", "#4DA3FF");
      int8Status.textContent = "Active native integer pipe";
      int8Status.setAttribute("fill", "#4DA3FF");
      int8Detail.textContent = "Higher peak throughput";

      fp16Box.setAttribute("fill", "#0D1A2B");
      fp16Box.setAttribute("stroke", "#243852");
      fp16Title.setAttribute("fill", "#9BB0C7");
      fp16Status.textContent = "Bypassed for expert weights";
      fp16Status.setAttribute("fill", "#7189A6");
      fp16Detail.textContent = "No FP16 register inflation";

      arrowOutTop.setAttribute("stroke", "#4DA3FF");
      arrowOutTop.removeAttribute("stroke-dasharray");
      arrowOutTop.setAttribute("marker-end", "url(#arrow-blue)");
      arrowOutBot.setAttribute("stroke", "#5D738E");
      arrowOutBot.setAttribute("stroke-dasharray", "5 4");
      arrowOutBot.setAttribute("marker-end", "url(#arrow-muted)");

      reuseBox.setAttribute("stroke", "#34D399");
      if (isPrefill) {
        reuseTitle.textContent = "16-row tile reuse";
        reuseMetric.textContent = "2x";
        reuseMetric.setAttribute("fill", "#34D399");
        reuseLine1.textContent = "Same decoded tile";
        reuseLine2.textContent = "reused across rows";
        reuseFoot.textContent = "82 SMs saturated";
      } else {
        reuseTitle.textContent = "Bandwidth-lean pipe";
        reuseMetric.textContent = "0 spills";
        reuseMetric.setAttribute("fill", "#34D399");
        reuseLine1.textContent = "Compact 3.75 to 4.625";
        reuseLine2.textContent = "bpw expert fetches";
        reuseFoot.textContent = "Ready for DFlash-2";
      }

      notes.innerHTML = `
        <div class="note-col">
          <h3>Shared-memory decode</h3>
          <p>Compact codebook tables stay inside on-chip shared memory instead of expanding every weight into FP16 registers, keeping thread register count at or below 64 with zero local-memory spills.</p>
        </div>
        <div class="note-col">
          <h3>Native integer math</h3>
          <p>Decoded weights feed Ampere's K32 INT8 Tensor Core instructions directly, activating the higher-throughput integer pipeline that traditional FP16-unpack GGUF kernels leave idle.</p>
        </div>
        <div class="note-col">
          <h3>${isPrefill ? "Amortized prefill" : "Low-overhead single-token decode"}</h3>
          <p>${
            isPrefill
              ? "During prompt processing, a 16-row prompt tile reuses the exact same decoded weight tile twice, amortizing decode work across tokens."
              : "For single-token decode, compact FROST blocks shrink GDDR6X reads while leaving headroom for speculative verification batches."
          }</p>
        </div>
      `;
    } else {
      vramPayload.textContent = "Legacy 3/4-bit GGUF";
      vramSub.textContent = "Shrunk for bus only";
      decodeBox.setAttribute("stroke", "#F87171");
      decodeTitle.textContent = "Register unpack to FP16";
      decodeSub.textContent = "Extra inner-loop dequant ops";

      regFill.setAttribute("width", "198");
      regFill.setAttribute("fill", "#F87171");
      regLabel.textContent = "> 64 regs · spill risk";
      regLabel.setAttribute("fill", "#F87171");
      regOcc.textContent = "Occupancy drop or local-mem spill";

      arrowInt8.setAttribute("stroke", "#5D738E");
      arrowInt8.setAttribute("stroke-width", "1.5");
      arrowInt8.setAttribute("stroke-dasharray", "5 4");
      arrowInt8.setAttribute("marker-end", "url(#arrow-muted)");

      arrowFp16.setAttribute("stroke", "#F87171");
      arrowFp16.setAttribute("stroke-width", "2.5");
      arrowFp16.removeAttribute("stroke-dasharray");
      arrowFp16.setAttribute("marker-end", "url(#arrow-warn)");

      int8Box.setAttribute("fill", "#0D1A2B");
      int8Box.setAttribute("stroke", "#243852");
      int8Status.textContent = "Idle for bulk model weights";
      int8Status.setAttribute("fill", "#7189A6");
      int8Detail.textContent = "Integer throughput left unused";

      fp16Box.setAttribute("fill", "#2B141D");
      fp16Box.setAttribute("stroke", "#F87171");
      fp16Title.setAttribute("fill", "#F0F6FC");
      fp16Status.textContent = "Inflated FP16 operands";
      fp16Status.setAttribute("fill", "#F87171");
      fp16Detail.textContent = "Higher register footprint";

      arrowOutTop.setAttribute("stroke", "#5D738E");
      arrowOutTop.setAttribute("stroke-dasharray", "5 4");
      arrowOutTop.setAttribute("marker-end", "url(#arrow-muted)");
      arrowOutBot.setAttribute("stroke", "#F87171");
      arrowOutBot.removeAttribute("stroke-dasharray");
      arrowOutBot.setAttribute("marker-end", "url(#arrow-warn)");

      reuseBox.setAttribute("stroke", "#F87171");
      reuseTitle.textContent = isPrefill ? "Limited tile reuse" : "Register pressure";
      reuseMetric.textContent = isPrefill ? "Inflated" : "Detour";
      reuseMetric.setAttribute("fill", "#F87171");
      reuseLine1.textContent = "Weights expanded to";
      reuseLine2.textContent = "FP16 before matmul";
      reuseFoot.textContent = "INT8 pipe starved";

      notes.innerHTML = `
        <div class="note-col">
          <h3>Register pressure penalty</h3>
          <p>Unpacking and dequantizing every weight to FP16 inside inner loops burns extra registers and arithmetic instructions, risking warp occupancy loss or local-memory spills past 64 regs/thread.</p>
        </div>
        <div class="note-col">
          <h3>Inflated weight footprints</h3>
          <p>Expanding compressed weights into 16-bit floats before matrix multiplication inflates intermediate footprints and limits weight reuse across prompt rows.</p>
        </div>
        <div class="note-col">
          <h3>Idle integer Tensor Cores</h3>
          <p>Routing bulk expert matrix math through FP16 leaves Ampere's higher-throughput native K32 INT8 Tensor Core pipeline unused.</p>
        </div>
      `;
    }
  }

  bindSegmented("[data-kernel]", "data-kernel", (val) => {
    activeKernel = val;
    renderSiliconPipeline();
  });
  bindSegmented("[data-phase]", "data-phase", (val) => {
    activePhase = val;
    renderSiliconPipeline();
  });
  renderSiliconPipeline();

  /* =========================================================================
     Section 2: FROST Block Anatomy Inspector
     ========================================================================= */
  const frostBlockPanel = document.getElementById("frost-block-panel");
  const frost35Panel = document.getElementById("frost35-panel");
  const bankSwitchWrap = document.getElementById("bank-switch-wrap");
  const signBitToggle = document.getElementById("sign-bit-toggle");
  const signBitLabel = document.getElementById("sign-bit-label");
  const bitRegisterVis = document.getElementById("bit-register-vis");
  const frostGroupGrid = document.getElementById("frost-group-grid");
  const groupMatrixCaption = document.getElementById("group-matrix-caption");

  let activeFrost = "frost3";
  let activeSeg = "scale";
  let activeBank = 0;

  const frostSpecs = {
    frost3: {
      name: "FROST3 (GGUF type 160)",
      eq: "2 B scale + 10 B group indices + 48 B weight indices = 60 bytes per 128 weights (3.75 bpw)",
      bpw: "3.75 bpw",
      scaleBytes: "2 B",
      groupsBytes: "10 B",
      weightsBytes: "48 B",
      weightsName: "128 x 3-bit codebook lookups",
      flex: [10, 22, 68],
      details: {
        scale: {
          title: "2-byte FP16 scale with dual-bank sign bit",
          body: "Bit 15 of the half-precision block scale doubles as a zero-overhead 1-bit selector between two learned codebook banks stored under tundra.frost.* metadata. Toggle the sign bit above to switch banks."
        },
        groups: {
          title: "10 bytes: 16 groups x 5-bit codebook table index",
          body: "16 groups of 8 weights each store a 5-bit index (16 x 5 / 8 = 10 B) pointing to one of 32 learned codebook tables inside the selected codebook bank."
        },
        weights: {
          title: "48 bytes: 128 weights x 3-bit codebook lookup index",
          body: "Each of the 128 weights stores a 3-bit lookup index (128 x 3 / 8 = 48 B) decoded directly inside Ampere shared memory into INT8 Tensor Core operands."
        }
      },
      tableMod: 32
    },
    frost4: {
      name: "FROST4 (GGUF type 161)",
      eq: "2 B scale + 8 B group indices + 64 B signed 4-bit weights = 74 bytes per 128 weights (4.625 bpw)",
      bpw: "4.625 bpw",
      scaleBytes: "2 B",
      groupsBytes: "8 B",
      weightsBytes: "64 B",
      weightsName: "128 x signed 4-bit values",
      flex: [8, 18, 74],
      details: {
        scale: {
          title: "2-byte FP16 scale with dual-bank sign bit",
          body: "Bit 15 of the FP16 block scale selects codebook bank 0 or bank 1 from tundra.frost.*, giving every 128-weight block access to two calibrated distributions without spending extra bits."
        },
        groups: {
          title: "8 bytes: 16 groups x 4-bit codebook table index",
          body: "Each of the 16 groups (8 weights per group) stores a 4-bit table index (16 x 4 / 8 = 8 B) selecting among 16 calibrated tables in the active bank."
        },
        weights: {
          title: "64 bytes: 128 weights x signed 4-bit values",
          body: "Each of the 128 weights occupies 4 bits (128 x 4 / 8 = 64 B), delivering higher dynamic resolution while feeding the exact same sm_86 K32 INT8 Tensor Core pipeline."
        }
      },
      tableMod: 16
    }
  };

  function renderBitRegister() {
    if (!bitRegisterVis) return;
    bitRegisterVis.innerHTML = "";
    const bits = [activeBank ? "1" : "0", "0", "1", "1", "0", "1", "1", "0", "0", "1", "1", "0", "1", "0", "1", "1"];
    bits.forEach((b, idx) => {
      const el = document.createElement("div");
      el.className = "reg-bit" + (idx === 0 ? " is-sign" : idx < 6 ? " is-exp" : "");
      el.textContent = b;
      el.title = idx === 0 ? `Sign bit: selects Codebook Bank ${activeBank}` : idx < 6 ? "FP16 exponent bit" : "FP16 mantissa bit";
      bitRegisterVis.appendChild(el);
    });
  }

  function renderGroupGrid(mod) {
    if (!frostGroupGrid) return;
    frostGroupGrid.innerHTML = "";
    const sampleTables = [3, 11, 7, 14, 2, 19, 9, 5, 12, 27, 4, 15, 8, 21, 6, 13];
    for (let g = 0; g < 16; g++) {
      const cell = document.createElement("div");
      cell.className = "group-cell" + (activeBank === 1 ? " is-bank-1" : "");
      const tbl = (sampleTables[g] + activeBank * 5) % mod;
      cell.innerHTML = `<span>G${g}</span><strong>B${activeBank}·T${tbl}</strong>`;
      frostGroupGrid.appendChild(cell);
    }
    if (groupMatrixCaption) {
      groupMatrixCaption.textContent = `Active bank: Bank ${activeBank} (tundra.frost.*). Each of the 16 groups maps 8 weights to a ${mod === 32 ? "5-bit" : "4-bit"} table index.`;
    }
  }

  function renderFrostInspector() {
    const is35 = activeFrost === "frost35";
    if (frostBlockPanel) frostBlockPanel.hidden = is35;
    if (frost35Panel) frost35Panel.hidden = !is35;
    if (bankSwitchWrap) bankSwitchWrap.style.visibility = is35 ? "hidden" : "visible";
    if (is35) return;

    const spec = frostSpecs[activeFrost];
    document.getElementById("frost-format-name").textContent = spec.name;
    document.getElementById("frost-format-eq").textContent = spec.eq;
    document.getElementById("frost-format-bpw").textContent = spec.bpw;
    document.getElementById("seg-scale-bytes").textContent = spec.scaleBytes;
    document.getElementById("seg-groups-bytes").textContent = spec.groupsBytes;
    document.getElementById("seg-weights-bytes").textContent = spec.weightsBytes;
    document.getElementById("seg-weights-name").textContent = spec.weightsName;

    const segBtns = Array.from(document.querySelectorAll(".bit-seg"));
    segBtns.forEach((b, i) => {
      b.style.flexGrow = String(spec.flex[i]);
      b.classList.toggle("is-selected", b.getAttribute("data-seg") === activeSeg);
    });

    const d = spec.details[activeSeg];
    document.getElementById("seg-detail-title").textContent = d.title;
    document.getElementById("seg-detail-body").textContent = d.body;

    renderBitRegister();
    renderGroupGrid(spec.tableMod);
  }

  bindSegmented("[data-frost]", "data-frost", (val) => {
    activeFrost = val;
    renderFrostInspector();
  });

  document.querySelectorAll(".bit-seg").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSeg = btn.getAttribute("data-seg");
      renderFrostInspector();
    });
  });

  if (signBitToggle && signBitLabel) {
    signBitToggle.addEventListener("change", () => {
      activeBank = signBitToggle.checked ? 1 : 0;
      signBitLabel.textContent = `${activeBank} (Codebook bank ${activeBank})`;
      renderFrostInspector();
    });
  }
  renderFrostInspector();

  /* =========================================================================
     Section 3: Worked Example 1: Fidelity vs. Bit Budget
     ========================================================================= */
  const fidelityData = {
    main: [
      { model: "FROST4 (GPTAQ)", shard: "20.46 GB shard", frost: true, best: true, flips: 94, cvar: 0.4259, highconf: 9, tv: "Mean TV 0.03309" },
      { model: "UD-IQ4_XS", shard: "19.11 GB baseline", frost: false, best: false, flips: 125, cvar: 0.4761, highconf: 12, tv: "Mean TV 0.03637" },
      { model: "FROST3.5", shard: "18.28 GB shard", frost: true, best: false, flips: 162, cvar: 0.4973, highconf: 11, tv: "0.83 GB smaller than UD-IQ4_XS" },
      { model: "FROST3", shard: "17.18 GB shard", frost: true, best: false, flips: 194, cvar: 0.5535, highconf: 17, tv: "3.75 bpw routed experts" },
      { model: "IQ3_S", shard: "Conventional 3-bit", frost: false, best: false, flips: 248, cvar: null, highconf: null, tv: "Baseline 3-bit GGUF" },
      { model: "IQ3_XXS", shard: "Conventional 3-bit", frost: false, best: false, flips: 305, cvar: null, highconf: null, tv: "Baseline 3-bit GGUF" }
    ],
    holdout: [
      { model: "FROST4 (GPTAQ)", shard: "20.46 GB shard", frost: true, best: true, flips: 17, cvar: 0.3968, highconf: 0, tv: "Mean TV 0.03101" },
      { model: "UD-IQ4_XS", shard: "19.11 GB baseline", frost: false, best: false, flips: 22, cvar: 0.4455, highconf: 2, tv: "Mean TV 0.03342" },
      { model: "FROST3.5", shard: "18.28 GB shard", frost: true, best: false, flips: 31, cvar: 0.4878, highconf: 3, tv: "262K all-VRAM sweet spot" },
      { model: "FROST3", shard: "17.18 GB shard", frost: true, best: false, flips: 39, cvar: 0.5127, highconf: 4, tv: "3.75 bpw routed experts" }
    ]
  };

  let activeSplit = "main";
  let activeFidelityMetric = "flips";

  function renderFidelityChart() {
    const wrap = document.getElementById("fidelity-chart-wrap");
    if (!wrap) return;
    const rows = fidelityData[activeSplit].filter((r) => r[activeFidelityMetric] !== null);
    const maxVal = Math.max(...rows.map((r) => r[activeFidelityMetric]), 0.01);

    const list = document.createElement("div");
    list.className = "bar-list";

    rows.forEach((r) => {
      const val = r[activeFidelityMetric];
      const pct = maxVal > 0 ? Math.max(val === 0 ? 1.5 : (val / maxVal) * 100, 1.5) : 0;
      const formatted =
        activeFidelityMetric === "cvar"
          ? val.toFixed(4)
          : activeFidelityMetric === "flips"
          ? `${val} flips`
          : `${val} flips`;
      const fillClass = r.best ? "is-frost-best" : r.frost ? "is-frost" : "is-baseline";

      const row = document.createElement("div");
      row.className = "bar-row";
      row.innerHTML = `
        <div class="bar-model">
          <strong>${r.model}</strong>
          <span>${r.shard}</span>
        </div>
        <div class="bar-track" aria-hidden="true">
          <div class="bar-fill ${fillClass}" style="width: ${pct.toFixed(1)}%;"></div>
        </div>
        <div class="bar-val">
          ${formatted}
          <span class="bar-subval">${r.tv}</span>
        </div>
      `;
      list.appendChild(row);
    });

    wrap.innerHTML = "";
    wrap.appendChild(list);
  }

  bindSegmented("[data-split]", "data-split", (val) => {
    activeSplit = val;
    renderFidelityChart();
  });
  bindSegmented("[data-metric]", "data-metric", (val) => {
    activeFidelityMetric = val;
    renderFidelityChart();
  });
  renderFidelityChart();

  /* =========================================================================
     Section 4: 24 GB VRAM Packing Simulator
     ========================================================================= */
  const memProfiles = {
    frost3: {
      title: "FROST3 (17.18 GB shard) + full 262,144-token INT8 KV on GPU",
      sub: "Maximum headroom inside 24,122 MB usable VRAM; even fits 229,376 tokens in FP16 KV (24,169 MB).",
      free: "~1,745 MB free",
      verdict: "Meets 512 MB safety floor",
      pass: true,
      shardPct: 71.2,
      kvPct: 17.5,
      drafterPct: 4.1,
      legShard: "Model shard + shared Q8_0: 17.18 GB",
      legKv: "GPU INT8 KV cache: 262,144 tokens",
      legDrafter: "DFlash-2 (~212 MB) + graph buffers",
      legPeak: "Peak VRAM: 22,377 / 24,122 MB usable",
      gpuText:
        "All 10,240 routed experts, shared Q8_0 layers, full 262,144-token INT8 KV cache, and 212 MB DFlash-2 drafter fit cleanly with ~1,745 MB free.",
      ramText:
        "10.73 GB IQ4_NL per-layer N-gram lookup table stays in host RAM via --ple-io ram with zero GPU VRAM and zero SSD I/O.",
      cpuText:
        "tundra-vision runs mmproj-F16 (~858 MB) strictly on host CPU threads: 0 MB GPU VRAM and 1.15 s median encode across 14 measured images."
    },
    frost35: {
      title: "FROST3.5 (18.28 GB shard) + full 262,144-token INT8 KV on GPU",
      sub: "All 10,240 experts and the full 262K context window stay resident in GDDR6X with operational headroom to spare.",
      free: "~569 MB free",
      verdict: "Meets 512 MB safety floor",
      pass: true,
      shardPct: 75.8,
      kvPct: 17.6,
      drafterPct: 4.2,
      legShard: "Model shard + shared Q8_0: 18.28 GB",
      legKv: "GPU INT8 KV cache: 262,144 tokens",
      legDrafter: "DFlash-2 (~212 MB) + graph buffers",
      legPeak: "Peak VRAM: 23,553 / 24,122 MB usable",
      gpuText:
        "All 10,240 routed experts, shared Q8_0 dense layers, full 262K INT8 KV cache, and 212 MB DFlash-2 drafter. Generates at 189.6 tok/s after 261,888 tokens (224 to 238 tok/s on shorter prompts).",
      ramText:
        "10.73 GB IQ4_NL per-layer N-gram lookup table via --ple-io ram. Total host RAM sits near 19.6 GB during 21K-token workloads (~1,052 MB free VRAM).",
      cpuText:
        "tundra-vision runs mmproj-F16 (~858 MB) strictly on CPU threads: 0 MB GPU VRAM and 1.15 s median encode across 14 measured images."
    },
    frost4_naive: {
      title: "FROST4 (20.46 GB shard) + naive 131,072-token all-VRAM KV",
      sub: "Packing a 20.46 GB shard plus 131K KV entirely in VRAM breaches the 512 MB safety floor and leaves only half the target context window.",
      free: "~304 MB free",
      verdict: "Fails 512 MB safety floor",
      pass: false,
      shardPct: 84.8,
      kvPct: 11.4,
      drafterPct: 3.8,
      legShard: "Model shard + shared Q8_0: 20.46 GB",
      legKv: "All-VRAM INT8 KV (capped at 131,072 tok)",
      legDrafter: "DFlash-2 (~212 MB) + graph buffers",
      legPeak: "Peak VRAM: 24,285 MB (exceeds safe ceiling)",
      gpuText:
        "Naive all-VRAM placement peaks at 24,285 MB, squeezing free VRAM down to ~304 MB and risking OOM crashes during transient allocations.",
      ramText:
        "Host RAM only holds the 10.73 GB IQ4_NL N-gram table while failing to offload older KV pages.",
      cpuText:
        "tundra-vision still uses 0 MB GPU VRAM on CPU threads, so vision is not the culprit; the KV placement strategy is."
    },
    frost4_stream: {
      title: "FROST4 (20.46 GB shard) + Host-RAM-streamed 262,144-token KV",
      sub: "Using --kv-resident 65536 (or 98304) and --vram-reserve-mib 512 keeps all 10,240 experts pinned on GPU while streaming older KV pages through pinned host RAM.",
      free: "~756 MB free",
      verdict: "Meets 512 MB safety floor",
      pass: true,
      shardPct: 84.8,
      kvPct: 4.1,
      drafterPct: 7.9,
      legShard: "All 10,240 experts pinned on GPU: 20.46 GB",
      legKv: "Hot VRAM KV window: ~990 MB (+ 2.58 GB pinned RAM)",
      legDrafter: "DFlash-2 (~212 MB) + prefill borrow & buffers",
      legPeak: "Free VRAM: ~756 MB at --kv-resident 65536",
      gpuText:
        "All 10,240 experts stay pinned on GPU so decode never stalls on PCIe expert fetches: 195.6 to 226.8 tok/s decode and 5,012 to 5,676 tok/s prefill. Giant prefills can borrow expert-cache scratch temporarily and restore all experts before decode.",
      ramText:
        "10.73 GB N-gram table plus 2.58 GB cudaHostAlloc pinned host RAM for streamed KV pages (23.3 GB total host RAM), unlocking the full 262,144-token window with 0 SSD spill.",
      cpuText:
        "tundra-vision runs mmproj-F16 (~858 MB) strictly on CPU threads (0 MB VRAM, 1.15 s median encode across 14 images)."
    }
  };

  function renderMemoryProfile(key) {
    const p = memProfiles[key];
    if (!p) return;
    document.getElementById("mem-profile-title").textContent = p.title;
    document.getElementById("mem-profile-sub").textContent = p.sub;
    document.getElementById("mem-free-val").textContent = p.free;
    document.getElementById("mem-verdict-text").textContent = p.verdict;

    const verdict = document.getElementById("mem-verdict");
    verdict.classList.toggle("is-pass", p.pass);
    verdict.classList.toggle("is-fail", !p.pass);

    const track = document.getElementById("vram-bar-track");
    track.classList.toggle("is-over", !p.pass);

    document.getElementById("bar-shard").style.width = `${p.shardPct}%`;
    document.getElementById("bar-kv").style.width = `${p.kvPct}%`;
    document.getElementById("bar-drafter").style.width = `${p.drafterPct}%`;

    document.getElementById("leg-shard").textContent = p.legShard;
    document.getElementById("leg-kv").textContent = p.legKv;
    document.getElementById("leg-drafter").textContent = p.legDrafter;
    document.getElementById("leg-peak").textContent = p.legPeak;

    document.getElementById("tier-gpu-text").textContent = p.gpuText;
    document.getElementById("tier-ram-text").textContent = p.ramText;
    document.getElementById("tier-cpu-text").textContent = p.cpuText;
  }

  bindSegmented("[data-mem]", "data-mem", renderMemoryProfile);
  renderMemoryProfile("frost35");

  /* =========================================================================
     Section 5: Speculation (DFlash-2, PASTree-16, Sampling Trap)
     ========================================================================= */
  const dflashWrap = document.getElementById("dflash-chart-wrap");
  const specDflashPanel = document.getElementById("spec-dflash-panel");
  const specPastreePanel = document.getElementById("spec-pastree-panel");

  function renderDflashChart() {
    if (!dflashWrap) return;
    const groups = [
      {
        label: "FROST3.5 (300 W RTX 3090, 32K INT8 KV)",
        rows: [
          { name: "Plain decode (no draft)", val: 176.6, cls: "is-plain" },
          { name: "DFlash-2 (T = 0, greedy)", val: 238.2, cls: "is-best" },
          { name: "DFlash-2 (T = 0.8)", val: 230.4, cls: "" },
          { name: "DFlash-2 (post-21K prefill)", val: 230.2, cls: "" }
        ]
      },
      {
        label: "FROST4 (300 W RTX 3090, 32K INT8 KV)",
        rows: [
          { name: "Plain decode (no draft)", val: 172.3, cls: "is-plain" },
          { name: "DFlash-2 (T = 0, greedy)", val: 186.6, cls: "" },
          { name: "DFlash-2 (T = 0.8)", val: 207.5, cls: "is-best" }
        ]
      }
    ];

    const maxTps = 250;
    dflashWrap.innerHTML = groups
      .map(
        (g) => `
        <div class="dflash-group">
          <div class="dflash-group-label">${g.label}</div>
          ${g.rows
            .map(
              (r) => `
            <div class="dflash-row">
              <span>${r.name}</span>
              <div class="dflash-track"><div class="dflash-bar ${r.cls}" style="width: ${((r.val / maxTps) * 100).toFixed(1)}%;"></div></div>
              <strong>${r.val.toFixed(1)} tok/s</strong>
            </div>
          `
            )
            .join("")}
        </div>
      `
      )
      .join("");
  }
  renderDflashChart();

  let activeTreeMode = "tree";
  function renderPastreeSvg() {
    const svg = document.getElementById("pastree-svg");
    if (!svg) return;
    const isTree = activeTreeMode === "tree";

    // 16-node probability tree coordinates (Root + depth 1..4)
    const nodes = [
      { id: 0, x: 56, y: 140, lbl: "t0", accepted: true },
      { id: 1, x: 170, y: 80, lbl: "a1", accepted: true },
      { id: 2, x: 170, y: 150, lbl: "b1", accepted: false },
      { id: 3, x: 170, y: 220, lbl: "c1", accepted: false },

      { id: 4, x: 295, y: 46, lbl: "a2", accepted: false, linearMiss: true },
      { id: 5, x: 295, y: 102, lbl: "a2'", accepted: true, treeSave: true },
      { id: 6, x: 295, y: 154, lbl: "b2", accepted: false },
      { id: 7, x: 295, y: 204, lbl: "b2'", accepted: false },
      { id: 8, x: 295, y: 246, lbl: "c2", accepted: false },

      { id: 9, x: 425, y: 46, lbl: "a3", accepted: false },
      { id: 10, x: 425, y: 92, lbl: "a3'", accepted: true, treeSave: true },
      { id: 11, x: 425, y: 134, lbl: "a3''", accepted: false },
      { id: 12, x: 425, y: 176, lbl: "b3", accepted: false },
      { id: 13, x: 425, y: 220, lbl: "c3", accepted: false },

      { id: 14, x: 540, y: 92, lbl: "a4'", accepted: true, treeSave: true },
      { id: 15, x: 540, y: 142, lbl: "a4''", accepted: false }
    ];

    const edges = [
      [0, 1], [0, 2], [0, 3],
      [1, 4], [1, 5], [2, 6], [2, 7], [3, 8],
      [4, 9], [5, 10], [5, 11], [6, 12], [8, 13],
      [10, 14], [11, 15]
    ];

    const linearNodes = new Set([0, 1, 4, 9]);
    let html = "";

    edges.forEach(([u, v]) => {
      const a = nodes[u];
      const b = nodes[v];
      const onLinear = linearNodes.has(u) && linearNodes.has(v);
      const onAccepted = a.accepted && b.accepted;

      let stroke = "#2A4466";
      let width = 1.5;
      let opacity = 0.55;

      if (isTree) {
        if (onAccepted) {
          stroke = "#34D399";
          width = 3;
          opacity = 1;
        } else {
          stroke = "#3A5A80";
          opacity = 0.8;
        }
      } else {
        if (onLinear) {
          stroke = v === 4 || v === 9 ? "#F87171" : "#34D399";
          width = 2.8;
          opacity = 1;
        } else {
          opacity = 0.16;
        }
      }

      html += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${stroke}" stroke-width="${width}" opacity="${opacity}"/>`;
    });

    nodes.forEach((n) => {
      const onLinear = linearNodes.has(n.id);
      let fill = "#162C46";
      let stroke = "#3E5D82";
      let opacity = 1;

      if (isTree) {
        if (n.accepted) {
          fill = "#0D7A5F";
          stroke = "#34D399";
        } else if (n.linearMiss) {
          fill = "#3A1822";
          stroke = "#F87171";
        }
      } else {
        if (onLinear) {
          if (n.id <= 1) {
            fill = "#0D7A5F";
            stroke = "#34D399";
          } else {
            fill = "#3A1822";
            stroke = "#F87171";
          }
        } else {
          opacity = 0.18;
        }
      }

      html += `
        <g opacity="${opacity}">
          <circle cx="${n.x}" cy="${n.y}" r="17" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
          <text x="${n.x}" y="${n.y + 5}" text-anchor="middle" fill="#F0F6FC" font-size="13" font-family="IBM Plex Mono, monospace">${n.lbl}</text>
        </g>
      `;
    });

    const caption = document.getElementById("pastree-caption");
    if (caption) {
      caption.textContent = isTree
        ? "PASTree-16: a2 misses, but parallel branch a2' to a3' to a4' succeeds in the same pass (tau = 3.43)."
        : "Linear chain: a2 misses, discarding a3 and halting early (tau = 3.10).";
      caption.classList.toggle("is-linear", !isTree);
    }
    svg.innerHTML = html;
  }

  bindSegmented("[data-spec]", "data-spec", (val) => {
    const isDflash = val === "dflash";
    if (specDflashPanel) specDflashPanel.hidden = !isDflash;
    if (specPastreePanel) specPastreePanel.hidden = isDflash;
    if (!isDflash) renderPastreeSvg();
  });

  bindSegmented("[data-tree]", "data-tree", (val) => {
    activeTreeMode = val;
    renderPastreeSvg();
  });
  renderPastreeSvg();

  // Interactive Sampling Trap Switchboard
  const inTemp = document.getElementById("in-temp");
  const inTopp = document.getElementById("in-topp");
  const inTopk = document.getElementById("in-topk");
  const inMinp = document.getElementById("in-minp");

  function updateSamplingTrap() {
    if (!inTemp) return;
    const t = parseFloat(inTemp.value);
    const topp = parseFloat(inTopp.value);
    const topk = parseInt(inTopk.value, 10);
    const minp = parseFloat(inMinp.value);

    document.getElementById("val-temp").textContent = t.toFixed(2);
    document.getElementById("val-topp").textContent = topp.toFixed(2);
    document.getElementById("val-topk").textContent = String(topk);
    document.getElementById("val-minp").textContent = minp.toFixed(2);

    const isFiltered = t > 0 && (topk > 0 || topp < 1.0 || minp > 0);
    const outcome = document.getElementById("trap-outcome");
    const modeName = document.getElementById("trap-mode-name");
    const speed = document.getElementById("trap-speed");
    const fill = document.getElementById("trap-meter-fill");
    const explanation = document.getElementById("trap-explanation");

    outcome.classList.toggle("is-serial", isFiltered);

    if (isFiltered) {
      modeName.textContent = "Serial fallback mode (tau = 1, drafting off)";
      speed.textContent = "~41 tok/s (4x cliff)";
      fill.style.width = "25%";
      explanation.textContent =
        "Truncating and renormalizing distributions across a 16-branch tree breaks the fused GPU Gumbel-max path in Tundra's sm_86 Glimmer runner, silently dropping to serial mode even though the hardware and weights never changed.";
    } else if (t === 0) {
      modeName.textContent = "CUDA graph mode (GPU argmax / Gumbel-max)";
      speed.textContent = "~157 to 167 tok/s";
      fill.style.width = "100%";
      explanation.textContent =
        "Greedy decoding (T = 0) runs entirely inside the captured CUDA graph with PASTree-16 100% active at full throughput.";
    } else {
      modeName.textContent = "CUDA graph mode (fused GPU Gumbel-max)";
      speed.textContent = "~157 to 167 tok/s";
      fill.style.width = "96%";
      explanation.textContent =
        "Pure-temperature sampling (T > 0 with top_k = 0, top_p = 1.0, min_p = 0.0) stays inside the fused GPU Gumbel-max CUDA graph, preserving full PASTree-16 speed.";
    }
  }

  [inTemp, inTopp, inTopk, inMinp].forEach((el) => {
    if (el) el.addEventListener("input", updateSamplingTrap);
  });

  bindSegmented("[data-sample]", "data-sample", (preset) => {
    if (preset === "greedy") {
      inTemp.value = "0";
      inTopp.value = "1";
      inTopk.value = "0";
      inMinp.value = "0";
    } else if (preset === "pure") {
      inTemp.value = "0.2";
      inTopp.value = "1";
      inTopk.value = "0";
      inMinp.value = "0";
    } else {
      inTemp.value = "0.7";
      inTopp.value = "0.95";
      inTopk.value = "0";
      inMinp.value = "0";
    }
    updateSamplingTrap();
  });
  updateSamplingTrap();

  /* =========================================================================
     Section 6: Worked Example 3: Concurrency Crossover Lab
     ========================================================================= */
  const crossoverModes = [
    {
      id: "p1_off",
      label: "p1 (PASTree-16, fastpp OFF)",
      color: "#6E85A1",
      wall: { 4: 4.62, 8: 9.16, 16: 18.38 },
      ttft: { 4: 3.59, 8: 7.88, 16: 16.65 },
      tps: { 4: 166.3, 8: 167.7, 16: 167.2 }
    },
    {
      id: "p8_on",
      label: "p8 (fastpp ON)",
      color: "#0D7A5F",
      wall: { 4: 5.61, 8: 7.08, 16: 13.89 },
      ttft: { 4: 1.05, 8: 2.09, 16: 8.88 },
      tps: { 4: 137.0, 8: 216.8, 16: 221.1 }
    },
    {
      id: "p16_off",
      label: "p16 (fastpp OFF)",
      color: "#B45309",
      wall: { 4: 6.15, 8: 8.17, 16: 12.17 },
      ttft: { 4: 1.59, 8: 3.18, 16: 6.40 },
      tps: { 4: 124.9, 8: 188.0, 16: 252.5 }
    },
    {
      id: "p16_on",
      label: "p16 (fastpp ON)",
      color: "#0055E6",
      wall: { 4: 5.62, 8: 7.10, 16: 10.04 },
      ttft: { 4: 1.06, 8: 2.11, 16: 4.27 },
      tps: { 4: 136.7, 8: 216.4, 16: 306.1 }
    }
  ];

  const crossoverSummaries = {
    4: "At <strong>N = 4</strong>, single-slot <code>p1</code> (PASTree-16, fast-prefill OFF) wins wall time at <strong>4.62 s</strong> (166.3 tok/s) because 16 speculative draft tokens fill the Tensor Cores better than 4 real users.",
    8: "Between N = 4 and <strong>N = 8</strong>, paged continuous batching overtakes tree speculation: <code>p8</code> and <code>p16</code> with <code>--fast-prefill</code> finish in <strong>7.08 to 7.10 s</strong> (vs 9.16 s for <code>p1</code>) and cut 95th-percentile TTFT from 7.88 s down to <strong>2.09 s</strong>.",
    16: "At <strong>N = 16</strong>, <code>--parallel 16 --fast-prefill</code> cuts batch wall time 1.83x (18.38 s to 10.04 s), cuts 95th-percentile TTFT 3.9x (16.65 s to 4.27 s), boosts aggregate decode 1.83x (167.2 to 306.1 tok/s), and speeds delta prefill 1.66x (1,551 to 2,581 tok/s) with 1,322 MB free VRAM."
  };

  let activeConc = 16;
  let activeCMetric = "wall";

  function renderCrossoverChart() {
    const wrap = document.getElementById("crossover-chart-wrap");
    const summary = document.getElementById("crossover-summary");
    if (!wrap) return;

    const W = 620;
    const H = 290;
    const padL = 56;
    const padR = 164;
    const padT = 26;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const ns = [4, 8, 16];
    const xPos = { 4: padL + 24, 8: padL + plotW * 0.48, 16: padL + plotW - 14 };

    const maxY = activeCMetric === "wall" ? 20 : activeCMetric === "ttft" ? 18 : 340;
    const unit = activeCMetric === "tps" ? " tok/s" : " s";
    const yScale = (v) => padT + plotH - (v / maxY) * plotH;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="crossover-svg" role="img" aria-label="Concurrency crossover line chart across N=4, N=8, and N=16">`;

    // Crossover shaded band between N=4 and N=8
    svg += `<rect x="${xPos[4]}" y="${padT}" width="${xPos[8] - xPos[4]}" height="${plotH}" fill="#DCE9FF" opacity="0.45"/>`;
    svg += `<text x="${(xPos[4] + xPos[8]) / 2}" y="${padT + 18}" text-anchor="middle" fill="#0055E6" font-size="13" font-weight="600">Crossover zone</text>`;

    // Horizontal grid lines
    const ticks = activeCMetric === "tps" ? [0, 100, 200, 300] : [0, 5, 10, 15, 20].filter((v) => v <= maxY);
    ticks.forEach((tv) => {
      const y = yScale(tv);
      svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#D4DFEB" stroke-width="1"/>`;
      svg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#44566B" font-size="13" font-family="IBM Plex Mono, monospace">${tv}</text>`;
    });

    // Active N vertical guide
    svg += `<line x1="${xPos[activeConc]}" y1="${padT}" x2="${xPos[activeConc]}" y2="${padT + plotH}" stroke="#0D1B2A" stroke-width="1.5" stroke-dasharray="4 3"/>`;

    // X-axis labels
    ns.forEach((n) => {
      const isAct = n === activeConc;
      svg += `<text x="${xPos[n]}" y="${H - 12}" text-anchor="middle" fill="${isAct ? "#0D1B2A" : "#44566B"}" font-size="13" font-weight="${isAct ? "700" : "500"}">N = ${n}</text>`;
    });

    // Plot series
    const labelYs = [];
    crossoverModes.forEach((m) => {
      const pts = ns.map((n) => `${xPos[n]},${yScale(m[activeCMetric][n]).toFixed(1)}`).join(" ");
      const isPrimary = m.id === "p16_on" || m.id === "p1_off";
      svg += `<polyline points="${pts}" fill="none" stroke="${m.color}" stroke-width="${isPrimary ? 3 : 2.2}"/>`;
      ns.forEach((n) => {
        const cx = xPos[n];
        const cy = yScale(m[activeCMetric][n]);
        const r = n === activeConc ? 5.5 : 3.5;
        svg += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${m.color}" stroke="#FFFFFF" stroke-width="1.5"/>`;
      });

      const endVal = m[activeCMetric][16];
      labelYs.push({ m, y: yScale(endVal), val: m[activeCMetric][activeConc] });
    });

    // De-overlap right-hand legend labels
    labelYs.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labelYs.length; i++) {
      if (labelYs[i].y - labelYs[i - 1].y < 34) {
        labelYs[i].y = labelYs[i - 1].y + 34;
      }
    }

    labelYs.forEach((item) => {
      const lx = W - padR + 12;
      svg += `<text x="${lx}" y="${item.y - 2}" fill="${item.m.color}" font-size="13" font-weight="700">${item.m.label.split(" ")[0]} ${item.m.id.includes("on") ? "ON" : "OFF"}</text>`;
      svg += `<text x="${lx}" y="${item.y + 14}" fill="#44566B" font-size="13" font-family="IBM Plex Mono, monospace">N=${activeConc}: ${item.val}${unit}</text>`;
    });

    svg += `</svg>`;
    wrap.innerHTML = svg;

    if (summary) summary.innerHTML = crossoverSummaries[activeConc];
  }

  bindSegmented("[data-conc]", "data-conc", (val) => {
    activeConc = parseInt(val, 10);
    renderCrossoverChart();
  });
  bindSegmented("[data-cmetric]", "data-cmetric", (val) => {
    activeCMetric = val;
    renderCrossoverChart();
  });
  renderCrossoverChart();

  /* =========================================================================
     Section 7: CPU Core Partitioning Visualizer
     ========================================================================= */
  const coreGrid = document.getElementById("core-grid");

  function renderCpuPartitioning(mode) {
    const isPart = mode === "partitioned";
    if (coreGrid) {
      coreGrid.innerHTML = "";
      for (let c = 0; c < 16; c++) {
        const tile = document.createElement("div");
        if (isPart) {
          const isA = c < 8;
          tile.className = "core-tile " + (isA ? "is-worker-a" : "is-worker-b");
          tile.textContent = `C${c}·${isA ? "S1" : "S2"}`;
        } else {
          tile.className = "core-tile is-contended";
          tile.textContent = `C${c}·Mix`;
        }
        coreGrid.appendChild(tile);
      }
    }

    const decode = document.getElementById("cpu-decode");
    const decodeDelta = document.getElementById("cpu-decode-delta");
    const prefill = document.getElementById("cpu-prefill");
    const prefillDelta = document.getElementById("cpu-prefill-delta");
    const wait = document.getElementById("cpu-wait");
    const waitDelta = document.getElementById("cpu-wait-delta");

    if (!decode) return;
    if (isPart) {
      decode.textContent = "263";
      decodeDelta.textContent = "+81% vs 145";
      decodeDelta.className = "host-metric-delta is-good";
      prefill.textContent = "2,930";
      prefillDelta.textContent = "+92% vs 1,524";
      prefillDelta.className = "host-metric-delta is-good";
      wait.textContent = "1.4";
      waitDelta.textContent = "Down from 2,743 ms";
      waitDelta.className = "host-metric-delta is-good";
    } else {
      decode.textContent = "145";
      decodeDelta.textContent = "Core and cache contention";
      decodeDelta.className = "host-metric-delta is-bad";
      prefill.textContent = "1,524";
      prefillDelta.textContent = "Shared thread-pool stalls";
      prefillDelta.className = "host-metric-delta is-bad";
      wait.textContent = "2,743";
      waitDelta.textContent = "Host scheduling wait";
      waitDelta.className = "host-metric-delta is-bad";
    }
  }

  bindSegmented("[data-cpu]", "data-cpu", renderCpuPartitioning);
  renderCpuPartitioning("partitioned");
})();
