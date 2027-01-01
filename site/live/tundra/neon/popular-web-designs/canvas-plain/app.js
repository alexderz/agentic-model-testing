/* ==========================================================================
   TUNDRA v0.3.0 // AMPERE (RTX 3090 / sm_86) INTERACTIVE LOGIC
   Pure vanilla JS — zero external dependencies
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. MOBILE NAVIGATION & SCROLL SPY
     ------------------------------------------------------------------------ */
  const navToggle = document.getElementById('navToggle');
  const mobileDrawer = document.getElementById('mobileDrawer');

  if (navToggle && mobileDrawer) {
    navToggle.addEventListener('click', () => {
      const isOpen = !mobileDrawer.hidden;
      mobileDrawer.hidden = isOpen;
      mobileDrawer.classList.toggle('open', !isOpen);
      navToggle.setAttribute('aria-expanded', String(!isOpen));
      navToggle.textContent = isOpen ? 'Menu' : 'Close';
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileDrawer.hidden = true;
        mobileDrawer.classList.remove('open');
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.textContent = 'Menu';
      });
    });
  }

  // Scroll spy for sticky desktop nav
  const navLinks = Array.from(document.querySelectorAll('#desktopNav a'));
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = '#' + entry.target.id;
            navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
          }
        });
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );
    sections.forEach((s) => observer.observe(s));
  }

  /* ------------------------------------------------------------------------
     2. HERO FOUR-CONSTRAINT COUPLING MAP
     ------------------------------------------------------------------------ */
  const constraintInfo = [
    {
      text: 'Couples directly to FROST shared-memory decoding & 2× prefill weight-tile reuse.',
      href: '#silicon',
      label: 'Jump to Section 1 →'
    },
    {
      text: 'FROST3.5 saves 0.83 GB vs UD-IQ4_XS—unlocking full 262K all-VRAM context on 24 GB.',
      href: '#fidelity',
      label: 'Jump to Fidelity Data →'
    },
    {
      text: 'Keeping all 10,240 experts on GDDR6X preserves 195–238 tok/s even with streamed KV.',
      href: '#vram',
      label: 'Jump to 24 GB Lab →'
    },
    {
      text: 'Switch from PASTree-16 (N≤4) to --parallel 16 --fast-prefill (N=8..16) for 306.1 tok/s.',
      href: '#crossover',
      label: 'Jump to Crossover →'
    }
  ];

  const constraintBtns = document.querySelectorAll('#constraintList .constraint-item');
  const constraintText = document.getElementById('constraintCouplingText');
  const constraintJump = document.getElementById('constraintJumpLink');

  constraintBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.constraint);
      constraintBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      const info = constraintInfo[idx];
      if (info && constraintText && constraintJump) {
        constraintText.textContent = info.text;
        constraintJump.setAttribute('href', info.href);
        constraintJump.textContent = info.label;
      }
    });
  });

  /* ------------------------------------------------------------------------
     3. SECTION 1: SILICON PIPELINE ANIMATOR & REGISTER GAUGE
     ------------------------------------------------------------------------ */
  const btnPipeFrost = document.getElementById('btnPipeFrost');
  const btnPipeGguf = document.getElementById('btnPipeGguf');
  const btnPipeAnimToggle = document.getElementById('btnPipeAnimToggle');

  let pipeMode = 'frost';
  let pipeAnimating = true;
  let pipePhase = 0;

  function renderPipelineMode(mode) {
    pipeMode = mode;
    const isFrost = mode === 'frost';

    btnPipeFrost.classList.toggle('is-active', isFrost);
    btnPipeFrost.setAttribute('aria-pressed', String(isFrost));
    btnPipeGguf.classList.toggle('is-active', !isFrost);
    btnPipeGguf.setAttribute('aria-pressed', String(!isFrost));

    const accent = isFrost ? '#76b900' : '#e52020';
    const accentLight = isFrost ? '#bff230' : '#ff9c9c';
    const boxFill = isFrost ? '#151f09' : '#260b0b';
    const arrow = isFrost ? 'url(#arrowGreen)' : 'url(#arrowRed)';

    document.getElementById('pipeHeader').textContent = isFrost
      ? 'ACTIVE PATH: TUNDRA v0.3.0 FROST → ON-CHIP SHARED MEMORY → NATIVE K32 INT8 TENSOR CORES'
      : 'LEGACY PATH: TRADITIONAL 4-BIT GGUF → UNPACK TO FP16 IN REGISTERS → FP16 MATRIX MATH (INT8 IDLE)';
    document.getElementById('pipeHeader').setAttribute('fill', accentLight);

    document.getElementById('s1Top').setAttribute('fill', accent);
    document.getElementById('s1Line1').textContent = isFrost ? 'FROST 128-w Blocks' : 'Packed 3b/4b GGUF';
    document.getElementById('s1Line1').setAttribute('fill', accentLight);
    document.getElementById('s1Line2').textContent = isFrost ? '60 B (3.75) · 74 B (4.625)' : 'Disk-centric block layout';

    ['conn1', 'conn2', 'conn3'].forEach((id) => {
      const el = document.getElementById(id);
      el.setAttribute('stroke', accent);
      el.setAttribute('marker-end', arrow);
    });

    ['s2Box', 's3Box'].forEach((id) => {
      const el = document.getElementById(id);
      el.setAttribute('fill', boxFill);
      el.setAttribute('stroke', accent);
    });
    document.getElementById('s4Box').setAttribute('stroke', accent);

    document.getElementById('s2Tag').textContent = isFrost ? 'STAGE 2 · ON-CHIP SMEM' : 'STAGE 2 · REGISTER DETOUR';
    document.getElementById('s2Tag').setAttribute('fill', accentLight);
    document.getElementById('s2Title').textContent = isFrost ? 'Shared-Memory Decode' : 'Unpack & Dequant → FP16';
    document.getElementById('s2Line1').textContent = isFrost ? 'Codebook LUT in SMEM' : 'Extra ALU + reg pressure';
    document.getElementById('s2Line1').setAttribute('fill', isFrost ? '#d8f79b' : '#ffc2c2');
    document.getElementById('s2Line2').textContent = isFrost ? 'Zero FP16 register bloat' : 'Inflated weight footprint';

    document.getElementById('s3Tag').textContent = isFrost ? 'STAGE 3 · COMPUTE' : 'STAGE 3 · UNDERUTILIZED';
    document.getElementById('s3Tag').setAttribute('fill', accentLight);
    document.getElementById('s3Title').textContent = isFrost ? 'K32 INT8 Tensor Core' : 'FP16 Tensor Core Only';
    document.getElementById('s3Line1').textContent = isFrost ? 'Native integer MMA' : 'INT8 K32 pipeline unused';
    document.getElementById('s3Line1').setAttribute('fill', isFrost ? '#d8f79b' : '#ffc2c2');
    document.getElementById('s3Line2').textContent = isFrost ? '16-row tile: 2× reuse' : 'Limited prompt-row reuse';

    document.getElementById('s4Big').textContent = isFrost ? '≤64 regs' : '>64 regs';
    document.getElementById('s4Big').setAttribute('fill', accentLight);
    document.getElementById('s4Line1').textContent = isFrost ? '0 Local Spills' : 'Spill / Drop Risk';
    document.getElementById('s4Line2').textContent = isFrost ? 'Full Warp Occupancy' : 'Lower SM Residency';

    const bottomBox = document.getElementById('sBottomBox');
    bottomBox.setAttribute('fill', isFrost ? '#12180b' : '#240909');
    bottomBox.setAttribute('stroke', isFrost ? '#3f8500' : '#a81818');
    document.getElementById('sBottomTitle').textContent = isFrost
      ? 'PREFILL AMORTIZATION: 16-ROW PROMPT TILE REUSES EACH DECODED WEIGHT TILE 2×'
      : 'TRIPLE PENALTY: EXTRA REGISTERS + INFLATED INTERMEDIATES + IDLE NATIVE INT8 TENSOR CORES';
    document.getElementById('sBottomTitle').setAttribute('fill', accentLight);
    document.getElementById('sBottomSub').textContent = isFrost
      ? 'Decode cost is amortized across tokens while keeping the 65,536-register SM file spill-free.'
      : 'Exceeding 64 registers/thread forces Ampere SMs to either evict active warps or spill to slow local memory.';

    document.querySelectorAll('.pipe-dot').forEach((d) => d.setAttribute('fill', accentLight));

    // Metrics & Register Gauge
    const setPM = (id, text, good) => {
      const el = document.getElementById(id);
      el.textContent = text;
      el.className = 'pm-val ' + (good ? 'good' : 'bad');
    };

    setPM('pmPipeline', isFrost ? 'Native INT8 (K32)' : 'FP16 (INT8 Idle)', isFrost);
    setPM('pmRegs', isFrost ? '≤ 64 (Full Occupancy)' : '> 64 (Cliff Exceeded)', isFrost);
    setPM('pmSpills', isFrost ? '0 Spills' : 'Local-Mem Spill Risk', isFrost);
    setPM('pmReuse', isFrost ? '2× per 16-Row Tile' : 'Inflated / Limited', isFrost);

    const fill = document.getElementById('regBarFill');
    fill.style.width = isFrost ? '60%' : '86%';
    fill.style.backgroundColor = isFrost ? '#76b900' : '#e52020';

    document.getElementById('regMeterReadout').textContent = isFrost
      ? 'FROST Kernel: ≤64 regs/thread — Safe Zone'
      : 'Traditional GGUF Unpack: >64 regs/thread — Occupancy Drop / Spill Zone';
    document.getElementById('regMeterNote').textContent = isFrost
      ? 'Staying at or below 64 registers per thread lets Ampere keep maximum warps resident per SM, hiding GDDR6X latency without spilling registers to slow local memory.'
      : 'Unpacking low-bit weights to FP16 in registers consumes extra registers and arithmetic instructions every inner-loop tile, pushing past the 64-reg/thread residency cliff.';
  }

  if (btnPipeFrost && btnPipeGguf) {
    btnPipeFrost.addEventListener('click', () => renderPipelineMode('frost'));
    btnPipeGguf.addEventListener('click', () => renderPipelineMode('gguf'));
  }

  if (btnPipeAnimToggle) {
    btnPipeAnimToggle.addEventListener('click', () => {
      pipeAnimating = !pipeAnimating;
      btnPipeAnimToggle.textContent = pipeAnimating ? 'Pause Flow' : 'Resume Flow';
    });
  }

  function animatePipePackets() {
    if (pipeAnimating) {
      pipePhase = (pipePhase + (pipeMode === 'frost' ? 0.018 : 0.009)) % 1;
      const dots = document.querySelectorAll('.pipe-dot');
      if (dots.length === 3) {
        dots[0].setAttribute('cx', (200 + pipePhase * 52).toFixed(1));
        dots[1].setAttribute('cx', (472 + pipePhase * 52).toFixed(1));
        dots[2].setAttribute('cx', (734 + pipePhase * 42).toFixed(1));
      }
    }
    requestAnimationFrame(animatePipePackets);
  }
  requestAnimationFrame(animatePipePackets);

  /* ------------------------------------------------------------------------
     4. SECTION 2: FROST 128-WEIGHT BLOCK ANATOMY EXPLORER
     ------------------------------------------------------------------------ */
  const frostSpecs = {
    frost3: {
      desc: '<strong>FROST3 (GGUF Type 160):</strong> 60 bytes per 128 weights = <code>3.75 bits/weight</code>. Click any byte segment below to inspect its exact bit packing.',
      formula: '2 B + 10 B + 48 B = 60 bytes / 128 weights',
      bpw: '3.750 bpw',
      widths: [10, 18, 72],
      labels: ['2 B', '10 B', '48 B'],
      shorts: ['Scale', '16×5b LUT', '128×3b indices'],
      details: {
        scale: {
          title: 'FP16 Block Scale + Dual-Bank Codebook Selector (2 Bytes)',
          tag: 'tundra.frost.*',
          body: 'Every 128-weight block stores one 2-byte half-precision scale factor. Its <strong>sign bit doubles as a free 1-bit selector</strong> between learned codebook Bank 0 and Bank 1 stored in GGUF metadata.',
          showBits: true
        },
        groups: {
          title: 'Per-Group Codebook Table Indices (10 Bytes)',
          tag: '16 groups × 5 bits',
          body: 'The 128 weights are subdivided into <strong>16 groups of 8 weights</strong>. Each group carries a 5-bit codebook table index: <code>16 × 5 / 8 = 10 bytes</code>, letting local weight distributions pick specialized LUT tables.',
          showBits: false
        },
        weights: {
          title: 'Bit-Packed 3-Bit Codebook Lookup Indices (48 Bytes)',
          tag: '128 weights × 3 bits',
          body: 'All 128 weights store compact 3-bit indices into their group’s codebook table: <code>128 × 3 / 8 = 48 bytes</code>. Decoded directly in Ampere shared memory straight into <code>K32 INT8</code> Tensor Cores.',
          showBits: false
        }
      }
    },
    frost4: {
      desc: '<strong>FROST4 (GGUF Type 161):</strong> 74 bytes per 128 weights = <code>4.625 bits/weight</code>. Pairs dual-bank metadata with signed 4-bit weights and GPTAQ calibration.',
      formula: '2 B + 8 B + 64 B = 74 bytes / 128 weights',
      bpw: '4.625 bpw',
      widths: [9, 14, 77],
      labels: ['2 B', '8 B', '64 B'],
      shorts: ['Scale', '16×4b LUT', '128×4b signed'],
      details: {
        scale: {
          title: 'FP16 Block Scale + Dual-Bank Codebook Selector (2 Bytes)',
          tag: 'tundra.frost.*',
          body: 'Identical 2-byte <code>FP16</code> block scale geometry: the sign bit selects between learned codebook Bank 0 or Bank 1 inside <code>tundra.frost.*</code> metadata with zero extra storage overhead.',
          showBits: true
        },
        groups: {
          title: 'Per-Group Codebook Table Indices (8 Bytes)',
          tag: '16 groups × 4 bits',
          body: 'Across the 16 groups of 8 weights, <code>FROST4</code> uses 4-bit group table indices: <code>16 × 4 / 8 = 8 bytes</code>—tightly aligned to byte boundaries for fast shared-memory unpack.',
          showBits: false
        },
        weights: {
          title: 'Packed Signed 4-Bit Weight Payload (64 Bytes)',
          tag: '128 weights × signed 4 bits',
          body: '128 weights × signed 4-bit values = <code>128 × 4 / 8 = 64 bytes</code>. Combined with GPTAQ calibration, <code>FROST4</code> cuts 1-nat confident flips by <strong>25% vs. UD-IQ4_XS</strong>.',
          showBits: false
        }
      }
    },
    frost35: {
      desc: '<strong>FROST3.5 (Asymmetric Projection Packing):</strong> Assigns <code>FROST3</code> (60 B) to <code>gate</code> &amp; <code>up</code> projections and <code>FROST4</code> (74 B) exclusively to the residual-stream <code>down</code> projection.',
      formula: '(60 B + 60 B + 74 B) / 3 = 64.67 avg bytes / 128 weights',
      bpw: '~4.04 bpw',
      widths: [10, 17, 73],
      labels: ['2 B', '9.3 B avg', '53.3 B avg'],
      shorts: ['Scale', 'Group LUT', '2×F3 + 1×F4'],
      details: {
        scale: {
          title: 'Shared 128-Weight Geometry Across All 3 Expert Projections',
          tag: 'Type 160 + Type 161',
          body: 'Because <code>FROST3</code> and <code>FROST4</code> share the exact same 128-weight (16×8) block structure and dual-bank <code>FP16</code> sign-bit scale, kernels compose them seamlessly inside every routed expert.',
          showBits: true
        },
        groups: {
          title: 'Asymmetric Bit Allocation: Protect the Residual Stream',
          tag: '+0.875 bpw on down_proj',
          body: '<code>gate</code> and <code>up</code> use <code>FROST3</code> (10 B group indices) since their noise stays inside the nonlinear activation; <code>down</code> upgrades to <code>FROST4</code> (8 B group indices + signed 4-bit weights) before summing into the residual stream.',
          showBits: false
        },
        weights: {
          title: 'Why ~0.29 bpw Extra Unlocks the 24 GB Sweet Spot',
          tag: '18.28 GB Main Shard',
          body: 'Averaging <code>~4.04 bpw</code> shrinks the main shard to <strong>18.28 GB</strong> (0.83 GB smaller than <code>UD-IQ4_XS</code>) while cutting confident flips by <strong>35% vs. IQ3_S</strong> and <strong>47% vs. IQ3_XXS</strong>.',
          showBits: false
        }
      }
    }
  };

  let activeFrost = 'frost3';
  let activeSeg = 'scale';
  let signBit = 0;

  function renderFrost() {
    const spec = frostSpecs[activeFrost];
    document.getElementById('frostDesc').innerHTML = spec.desc;
    document.getElementById('frostFormula').textContent = spec.formula;
    document.getElementById('frostBpw').textContent = spec.bpw;

    const segs = document.querySelectorAll('#byteStrip .byte-seg');
    segs[0].style.width = spec.widths[0] + '%';
    segs[1].style.width = spec.widths[1] + '%';
    segs[2].style.width = spec.widths[2] + '%';

    document.getElementById('segScaleBytes').textContent = spec.labels[0];
    document.getElementById('segGroupBytes').textContent = spec.labels[1];
    document.getElementById('segWeightBytes').textContent = spec.labels[2];
    document.getElementById('segGroupShort').textContent = spec.shorts[1];
    document.getElementById('segWeightShort').textContent = spec.shorts[2];

    segs.forEach((s) => s.classList.toggle('is-selected', s.dataset.seg === activeSeg));

    const det = spec.details[activeSeg];
    document.getElementById('segDetailTitle').textContent = det.title;
    document.getElementById('segDetailTag').textContent = det.tag;
    document.getElementById('segDetailBody').innerHTML = det.body;
    document.getElementById('fp16BitWidget').style.display = det.showBits ? 'block' : 'none';
  }

  document.querySelectorAll('[data-frost]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFrost = btn.dataset.frost;
      document.querySelectorAll('[data-frost]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderFrost();
    });
  });

  document.querySelectorAll('#byteStrip .byte-seg').forEach((seg) => {
    seg.addEventListener('click', () => {
      activeSeg = seg.dataset.seg;
      renderFrost();
    });
  });

  const btnSignBit = document.getElementById('btnSignBit');
  if (btnSignBit) {
    btnSignBit.addEventListener('click', () => {
      signBit = signBit === 0 ? 1 : 0;
      document.getElementById('signBitVal').textContent = String(signBit);
      document.getElementById('bankBadge').textContent = `CODEBOOK BANK ${signBit} ACTIVE`;
    });
  }
  renderFrost();

  /* ------------------------------------------------------------------------
     5. SECTION 3: FIDELITY BENCHMARK EXPLORER
     ------------------------------------------------------------------------ */
  const fidelityData = {
    main: [
      { name: 'FROST4 (GPTAQ)', sub: '20.46 GB shard', type: 'frost-best', flips: 94, p90: 9, cvar: 0.4259, tv: 0.03309 },
      { name: 'UD-IQ4_XS (Baseline)', sub: '19.11 GB shard', type: 'baseline', flips: 125, p90: 12, cvar: 0.4761, tv: 0.03637 },
      { name: 'FROST3.5 (Asymmetric)', sub: '18.28 GB shard', type: 'frost', flips: 162, p90: 11, cvar: 0.4973, tv: null },
      { name: 'FROST3 (Type 160)', sub: '17.18 GB shard', type: 'frost', flips: 194, p90: 17, cvar: 0.5535, tv: null },
      { name: 'IQ3_S (3-bit Baseline)', sub: 'Conventional 3b', type: 'weak', flips: 248, p90: null, cvar: null, tv: null },
      { name: 'IQ3_XXS (3-bit Baseline)', sub: 'Conventional 3b', type: 'weak', flips: 305, p90: null, cvar: null, tv: null }
    ],
    holdout: [
      { name: 'FROST4 (GPTAQ)', sub: '20.46 GB shard', type: 'frost-best', flips: 17, p90: 0, cvar: 0.3968, tv: 0.03101 },
      { name: 'UD-IQ4_XS (Baseline)', sub: '19.11 GB shard', type: 'baseline', flips: 22, p90: 2, cvar: 0.4455, tv: 0.03342 },
      { name: 'FROST3.5 (Asymmetric)', sub: '18.28 GB shard', type: 'frost', flips: 31, p90: 3, cvar: 0.4878, tv: null },
      { name: 'FROST3 (Type 160)', sub: '17.18 GB shard', type: 'frost', flips: 39, p90: 4, cvar: 0.5127, tv: null }
    ]
  };

  const metricMeta = {
    flips: { label: '1-Nat Strong Disagreements', fmt: (v) => String(v), maxMain: 315, maxHold: 42 },
    p90: { label: 'High-Confidence Flips (BF16 p ≥ 0.90)', fmt: (v) => String(v), maxMain: 19, maxHold: 5 },
    cvar: { label: 'CVaR 1% Worst-Tail TV Distance', fmt: (v) => v.toFixed(4), maxMain: 0.60, maxHold: 0.56 },
    tv: { label: 'Mean Full-Vocab TV Distance', fmt: (v) => v.toFixed(5), maxMain: 0.040, maxHold: 0.038 }
  };

  let fidSplit = 'main';
  let fidMetric = 'flips';

  function renderFidelity() {
    const rows = fidelityData[fidSplit].filter((r) => r[fidMetric] !== null);
    const meta = metricMeta[fidMetric];
    const maxVal = fidSplit === 'main' ? meta.maxMain : meta.maxHold;
    const splitName = fidSplit === 'main' ? 'Main Set (24,249 pos)' : 'Holdout Set (7,738 pos)';
    document.getElementById('fidelityChartTitle').textContent = `${meta.label} — ${splitName} (Lower is Better)`;

    const container = document.getElementById('fidelityBars');
    container.innerHTML = rows
      .map((r) => {
        const val = r[fidMetric];
        const pct = val === 0 ? 1.5 : Math.max(4, Math.min(100, (val / maxVal) * 100));
        return `
          <div class="bar-row">
            <div class="bar-row-name">${r.name}<span class="bar-row-sub">${r.sub}</span></div>
            <div class="bar-track"><div class="bar-fill ${r.type}" style="width:${pct.toFixed(1)}%"></div></div>
            <div class="bar-val">${meta.fmt(val)}</div>
          </div>
        `;
      })
      .join('');
  }

  document.querySelectorAll('[data-split]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fidSplit = btn.dataset.split;
      document.querySelectorAll('[data-split]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderFidelity();
    });
  });

  document.querySelectorAll('[data-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fidMetric = btn.dataset.metric;
      document.querySelectorAll('[data-metric]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderFidelity();
    });
  });
  renderFidelity();

  /* ------------------------------------------------------------------------
     6. SECTION 4: 24 GB VRAM BUDGET SIMULATOR
     ------------------------------------------------------------------------ */
  const vramProfiles = {
    frost3: {
      badge: 'PASSES 512 MB FLOOR (+1,233 MB margin)',
      badgeClass: 'badge badge-green',
      weightsPct: 68.7,
      kvPct: 16.2,
      runPct: 4.6,
      overPct: 0,
      weightsLbl: 'FROST3 17.18 GB',
      kvLbl: '262K INT8 KV',
      runLbl: 'Buf',
      caption: 'Peak: 22,377 MB / 24,122 MB usable — even fits 229,376 tok in FP16 KV (24,169 MB)',
      peak: '22,377 MB',
      free: '~1,745 MB',
      freeClass: 'ok',
      ctx: '262,144 INT8 VRAM',
      speed: '220+ tok/s',
      speedClass: 'ok',
      calloutClass: 'callout',
      callout: '<strong>FROST3 (17.18 GB shard):</strong> Leaves <code>~1,745 MB</code> of free VRAM headroom even with a full <code>262,144</code>-token <code>INT8</code> KV cache, all 10,240 experts, <code>DFlash-2</code>, and CPU vision—and can even hold <code>229,376</code> tokens in <code>FP16</code> KV (<code>24,169 MB</code>).'
    },
    frost35: {
      badge: 'PASSES 512 MB FLOOR · PRACTICAL SWEET SPOT',
      badgeClass: 'badge badge-green',
      weightsPct: 73.1,
      kvPct: 16.2,
      runPct: 4.9,
      overPct: 0,
      weightsLbl: 'FROST3.5 18.28 GB',
      kvLbl: '262K INT8 KV',
      runLbl: 'Buf',
      caption: 'Peak: 23,553 MB / 24,122 MB usable (all 10,240 experts resident on GDDR6X)',
      peak: '23,553 MB',
      free: '~569 MB (262K)',
      freeClass: 'ok',
      ctx: '262,144 INT8 VRAM',
      speed: '189.6–238 tok/s',
      speedClass: 'ok',
      calloutClass: 'callout',
      callout: '<strong>FROST3.5 (18.28 GB shard):</strong> Fits the entire <code>262,144</code>-token <code>INT8</code> KV cache on-GPU at <code>23,553 MB</code> peak (<code>~569 MB</code> free at 261,888 tokens; <code>~1,052 MB</code> free &amp; <code>19.6 GB</code> host RAM at 21K), sustaining <strong>189.6 tok/s</strong> after reading 261,888 tokens (<code>224–238 tok/s</code> shorter prompts).'
    },
    frost4_naive: {
      badge: 'FAILS 512 MB OPERATIONAL SAFETY FLOOR',
      badgeClass: 'badge badge-red',
      weightsPct: 81.8,
      kvPct: 8.6,
      runPct: 4.0,
      overPct: 2.7,
      weightsLbl: 'FROST4 20.46 GB',
      kvLbl: '131K KV',
      runLbl: 'Buf',
      caption: 'Peak: 24,285 MB — breaches 512 MB floor (~304 MB free) and caps context at 131K!',
      peak: '24,285 MB',
      free: '~304 MB (FAIL)',
      freeClass: 'fail',
      ctx: '131,072 INT8 (Capped)',
      speed: 'OOM Risk',
      speedClass: 'fail',
      calloutClass: 'callout callout-danger',
      callout: '<strong>Why Naive All-VRAM Placement Fails on FROST4 (20.46 GB):</strong> Even halving context to <code>131,072</code> tokens peaks at <strong><code>24,285 MB</code></strong>, leaving only <code>~304 MB</code> free on a <code>24,122 MB</code> usable card and violating the <code>512 MB</code> operational safety floor.'
    },
    frost4_stream: {
      badge: 'PASSES FLOOR · 262K UNLOCKED VIA PINNED RAM',
      badgeClass: 'badge badge-green',
      weightsPct: 81.8,
      kvPct: 4.0,
      runPct: 6.0,
      overPct: 0,
      weightsLbl: 'FROST4 20.46 GB (10,240 Experts)',
      kvLbl: '990 MB Hot',
      runLbl: 'Buf',
      caption: 'Peak keeps ~756 MB free VRAM + 2.58 GB cudaHostAlloc pinned RAM (23.3 GB total host RAM)',
      peak: '~23,366 MB',
      free: '~756 MB (PASS)',
      freeClass: 'ok',
      ctx: '262,144 Streamed KV',
      speed: '195.6–226.8 tok/s',
      speedClass: 'ok',
      calloutClass: 'callout',
      callout: '<strong>Tundra Solution (<code>--kv-resident 65536 --vram-reserve-mib 512</code>):</strong> Keep <strong>all 10,240 experts pinned on GPU</strong> and stream only cold KV pages between <code>~990 MB</code> hot VRAM and <code>2.58 GB</code> of <code>cudaHostAlloc</code> pinned host RAM. Unlocks the full <code>262,144</code>-token window with <strong>~756 MB free VRAM</strong>, <code>195.6–226.8 tok/s</code> decode, and <code>5,012–5,676 tok/s</code> prefill.'
    }
  };

  function renderVram(key) {
    const p = vramProfiles[key];
    const badge = document.getElementById('vramStatusBadge');
    badge.textContent = p.badge;
    badge.className = p.badgeClass;

    const sw = document.getElementById('vSegWeights');
    const sk = document.getElementById('vSegKv');
    const sr = document.getElementById('vSegRun');
    const so = document.getElementById('vSegOver');

    sw.style.width = p.weightsPct + '%';
    sw.textContent = p.weightsLbl;
    sk.style.width = p.kvPct + '%';
    sk.textContent = p.kvLbl;
    sr.style.width = p.runPct + '%';
    sr.textContent = p.runLbl;
    so.style.width = p.overPct + '%';
    so.textContent = p.overPct > 0 ? '!' : '';

    document.getElementById('vramBarCaption').textContent = p.caption;
    document.getElementById('vStatPeak').textContent = p.peak;
    const fEl = document.getElementById('vStatFree');
    fEl.textContent = p.free;
    fEl.className = 'vram-stat-val ' + p.freeClass;

    document.getElementById('vStatCtx').textContent = p.ctx;
    const spEl = document.getElementById('vStatSpeed');
    spEl.textContent = p.speed;
    spEl.className = 'vram-stat-val ' + p.speedClass;

    const co = document.getElementById('vramCallout');
    co.className = p.calloutClass;
    co.innerHTML = p.callout;
  }

  document.querySelectorAll('[data-vram]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-vram]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderVram(btn.dataset.vram);
    });
  });
  renderVram('frost35');

  /* ------------------------------------------------------------------------
     7. SECTION 5: DFLASH-2 BARS & INTERACTIVE SAMPLING TRAP
     ------------------------------------------------------------------------ */
  const dflashData = {
    frost35: {
      bars: [
        { name: 'Plain Decode (No Draft)', sub: 'Memory-bandwidth bound', val: 176.6, cls: 'baseline' },
        { name: 'DFlash-2 (T = 0.8)', sub: 'Sampled drafting', val: 230.4, cls: 'frost' },
        { name: 'DFlash-2 (T = 0 Greedy)', sub: '+34.9% lossless speedup', val: 238.2, cls: 'frost-best' }
      ],
      note: 'Longer benchmarks on FROST3.5 sustain <strong>224.3 tok/s</strong> greedy and <strong>230.2 tok/s</strong> post-21K prefill on a 300 W RTX 3090.'
    },
    frost4: {
      bars: [
        { name: 'Plain Decode (No Draft)', sub: 'Memory-bandwidth bound', val: 172.3, cls: 'baseline' },
        { name: 'DFlash-2 (T = 0 Greedy)', sub: 'Bit-for-bit identical', val: 186.6, cls: 'frost' },
        { name: 'DFlash-2 (T = 0.8)', sub: '+20.4% (higher acceptance)', val: 207.5, cls: 'frost-best' }
      ],
      note: 'On FROST4, sampling diversity at <code>T = 0.8</code> raises draft acceptance, lifting throughput from <code>172.3</code> plain to <strong>207.5 tok/s</strong>.'
    }
  };

  function renderDflash(key) {
    const d = dflashData[key];
    document.getElementById('dflashBars').innerHTML = d.bars
      .map((b) => {
        const pct = (b.val / 250) * 100;
        return `
          <div class="bar-row">
            <div class="bar-row-name">${b.name}<span class="bar-row-sub">${b.sub}</span></div>
            <div class="bar-track"><div class="bar-fill ${b.cls}" style="width:${pct.toFixed(1)}%"></div></div>
            <div class="bar-val">${b.val.toFixed(1)} t/s</div>
          </div>
        `;
      })
      .join('');
    document.getElementById('dflashNote').innerHTML = d.note;
  }

  document.querySelectorAll('[data-dflash]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-dflash]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderDflash(btn.dataset.dflash);
    });
  });
  renderDflash('frost35');

  // Sampling Trap Switchboard
  const slTemp = document.getElementById('slTemp');
  const slTopK = document.getElementById('slTopK');
  const slTopP = document.getElementById('slTopP');
  const slMinP = document.getElementById('slMinP');

  function updateTrapState() {
    const t = parseFloat(slTemp.value);
    const k = parseInt(slTopK.value, 10);
    const p = parseFloat(slTopP.value);
    const mp = parseFloat(slMinP.value);

    document.getElementById('valTemp').textContent = t.toFixed(2);
    document.getElementById('valTopK').textContent = String(k);
    document.getElementById('valTopP').textContent = p.toFixed(2);
    document.getElementById('valMinP').textContent = mp.toFixed(2);

    const isFiltered = t > 0 && (k > 0 || p < 1.0 || mp > 0);
    const box = document.getElementById('trapStatusBox');
    const badge = document.getElementById('trapBadge');
    const tau = document.getElementById('trapTau');
    const explain = document.getElementById('trapExplain');
    const speed = document.getElementById('trapSpeed');
    const sub = document.getElementById('trapSubSpeed');

    box.classList.toggle('is-trapped', isFiltered);

    if (isFiltered) {
      const triggers = [];
      if (k > 0) triggers.push(`top_k=${k}`);
      if (p < 1.0) triggers.push(`top_p=${p.toFixed(2)}`);
      if (mp > 0) triggers.push(`min_p=${mp.toFixed(2)}`);
      badge.className = 'badge badge-red';
      badge.textContent = 'SERIAL FALLBACK · 4× SPEED CLIFF!';
      tau.textContent = 'τ = 1.00 · Drafting Disabled';
      explain.innerHTML = `Filtered sampling (<code>T=${t.toFixed(2)}</code> with <code>${triggers.join(', ')}</code>) forces truncation &amp; renormalization across the 16-branch tree—breaking the fused GPU Gumbel-max CUDA graph and silently dropping the Glimmer runner into <strong>serial mode</strong>.`;
      speed.textContent = '~41 tok/s';
      sub.textContent = '4× Throughput Collapse';
    } else {
      badge.className = 'badge badge-green';
      badge.textContent = 'CUDA GRAPH MODE · PASTree-16 ACTIVE';
      tau.textContent = 'τ = 3.43 · GPU Gumbel-Max';
      explain.innerHTML = t === 0
        ? 'Greedy (<code>T = 0</code>) runs directly inside the captured CUDA graph. All 16 tree branches verify in parallel at full speed.'
        : `Pure-temperature sampling (<code>T = ${t.toFixed(2)}, top_k = 0, top_p = 1.00, min_p = 0.00</code>) uses Tundra’s fused <strong>GPU Gumbel-max</strong> sampler inside the CUDA graph, keeping <code>PASTree-16</code> 100% active.`;
      speed.textContent = t === 0 ? '~167 tok/s' : '~157–167 tok/s';
      sub.textContent = 'Full Speculative Throughput';
    }
  }

  [slTemp, slTopK, slTopP, slMinP].forEach((el) => {
    if (el) el.addEventListener('input', () => {
      document.querySelectorAll('[data-preset]').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      updateTrapState();
    });
  });

  const presets = {
    greedy: { t: 0, k: 0, p: 1.0, mp: 0 },
    pure: { t: 0.2, k: 0, p: 1.0, mp: 0 },
    trapped: { t: 0.2, k: 0, p: 0.95, mp: 0 }
  };

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pr = presets[btn.dataset.preset];
      slTemp.value = pr.t;
      slTopK.value = pr.k;
      slTopP.value = pr.p;
      slMinP.value = pr.mp;
      document.querySelectorAll('[data-preset]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      updateTrapState();
    });
  });
  updateTrapState();

  /* ------------------------------------------------------------------------
     8. SECTION 6: CONCURRENCY CROSSOVER SVG CHART
     ------------------------------------------------------------------------ */
  const xSeries = [
    {
      id: 'p16_on',
      label: 'p16 + fast-prefill ON',
      color: '#76b900',
      dash: '',
      vram: '1,322 MB free',
      pass: true,
      agg: { 4: 136.7, 8: 216.4, 16: 306.1 },
      wall: { 4: 5.62, 8: 7.10, 16: 10.04 },
      ttft: { 4: 1.06, 8: 2.11, 16: 4.27 }
    },
    {
      id: 'p8_on',
      label: 'p8 + fast-prefill ON',
      color: '#1eaedb',
      dash: '',
      vram: '1,328 MB free',
      pass: true,
      agg: { 4: 137.0, 8: 216.8, 16: 221.1 },
      wall: { 4: 5.61, 8: 7.08, 16: 13.89 },
      ttft: { 4: 1.05, 8: 2.09, 16: 8.88 }
    },
    {
      id: 'p16_off',
      label: 'p16 (fast-prefill OFF)',
      color: '#ef9100',
      dash: '6 4',
      vram: '7,334 MB free',
      pass: true,
      agg: { 4: 124.9, 8: 188.0, 16: 252.5 },
      wall: { 4: 6.15, 8: 8.17, 16: 12.17 },
      ttft: { 4: 1.59, 8: 3.18, 16: 6.40 }
    },
    {
      id: 'p1_off',
      label: 'p1 (PASTree-16, OFF)',
      color: '#d0d0d0',
      dash: '3 3',
      vram: '5,260 MB free',
      pass: true,
      agg: { 4: 166.3, 8: 167.7, 16: 167.2 },
      wall: { 4: 4.62, 8: 9.16, 16: 18.38 },
      ttft: { 4: 3.59, 8: 7.88, 16: 16.65 }
    }
  ];

  let activeN = 16;
  let activeXMetric = 'agg';

  function renderCrossover() {
    const svg = document.getElementById('crossoverSvg');
    const padL = 70, padR = 230, padT = 36, padB = 46;
    const W = 920, H = 290;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xPos = { 4: padL + 20, 8: padL + plotW * 0.5, 16: padL + plotW - 20 };

    const cfg = {
      agg: { title: 'AGGREGATE DECODE THROUGHPUT (tok/s — HIGHER IS BETTER)', min: 100, max: 320, ticks: [100, 150, 200, 250, 300], unit: ' tok/s' },
      wall: { title: 'TOTAL BATCH WALL TIME (seconds — LOWER IS BETTER)', min: 0, max: 20, ticks: [0, 5, 10, 15, 20], unit: ' s' },
      ttft: { title: '95TH-PERCENTILE TIME TO FIRST TOKEN (seconds — LOWER IS BETTER)', min: 0, max: 18, ticks: [0, 4, 8, 12, 16], unit: ' s' }
    }[activeXMetric];

    const yMap = (v) => padT + plotH - ((v - cfg.min) / (cfg.max - cfg.min)) * plotH;

    let out = `<rect width="${W}" height="${H}" fill="#0b0b0b"/>`;
    out += `<text x="${padL}" y="22" fill="#bff230" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700">${cfg.title}</text>`;

    // Crossover Zone Shading (between N=4 and N=8)
    const crossX1 = xPos[4] + (xPos[8] - xPos[4]) * 0.32;
    const crossX2 = xPos[4] + (xPos[8] - xPos[4]) * 0.78;
    out += `<rect x="${crossX1.toFixed(1)}" y="${padT}" width="${(crossX2 - crossX1).toFixed(1)}" height="${plotH}" fill="rgba(118, 185, 0, 0.08)"/>`;
    out += `<text x="${((crossX1 + crossX2) / 2).toFixed(1)}" y="${padT + 15}" fill="#bff230" font-family="ui-monospace, monospace" font-size="10" text-anchor="middle" font-weight="700">CROSSOVER ZONE</text>`;

    // Active N Highlight Column
    out += `<line x1="${xPos[activeN]}" y1="${padT}" x2="${xPos[activeN]}" y2="${padT + plotH}" stroke="#76b900" stroke-width="1.5" stroke-dasharray="4 3"/>`;

    // Y gridlines & labels
    cfg.ticks.forEach((t) => {
      const y = yMap(t);
      out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#242424" stroke-width="1"/>`;
      out += `<text x="${padL - 10}" y="${(y + 4).toFixed(1)}" fill="#a7a7a7" font-family="ui-monospace, monospace" font-size="11" text-anchor="end">${t}</text>`;
    });

    // Axes
    out += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#5e5e5e" stroke-width="1.5"/>`;
    out += `<line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#5e5e5e" stroke-width="1.5"/>`;

    // X labels
    [4, 8, 16].forEach((n) => {
      const isAct = n === activeN;
      out += `<text x="${xPos[n]}" y="${padT + plotH + 22}" fill="${isAct ? '#bff230' : '#cccccc'}" font-family="ui-monospace, monospace" font-size="12" font-weight="700" text-anchor="middle">N = ${n}</text>`;
    });

    // Lines & Points
    xSeries.forEach((s, idx) => {
      const pts = [4, 8, 16].map((n) => `${xPos[n]},${yMap(s[activeXMetric][n]).toFixed(1)}`).join(' ');
      out += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="${s.id === 'p16_on' ? 3 : 2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
      [4, 8, 16].forEach((n) => {
        const cx = xPos[n];
        const cy = yMap(s[activeXMetric][n]);
        const r = n === activeN ? 6 : 4;
        out += `<circle cx="${cx}" cy="${cy.toFixed(1)}" r="${r}" fill="${s.color}" stroke="#000" stroke-width="1.5"/>`;
      });

      // Right-hand Legend
      const ly = padT + 20 + idx * 48;
      const lx = W - padR + 22;
      out += `<line x1="${lx}" y1="${ly}" x2="${lx + 24}" y2="${ly}" stroke="${s.color}" stroke-width="3" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
      out += `<text x="${lx + 32}" y="${ly + 4}" fill="#ffffff" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700">${s.label}</text>`;
      out += `<text x="${lx + 32}" y="${ly + 20}" fill="${s.color}" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700">N=${activeN}: ${s[activeXMetric][activeN]}${cfg.unit}</text>`;
    });

    svg.innerHTML = out;

    // Summary Cards for selected N
    const cardsEl = document.getElementById('crossoverSummaryCards');
    const summaries = {
      4: [
        { cls: 'is-winner', tag: 'WINNER AT N = 4', title: 'p1 (PASTree-16, fast-prefill OFF)', body: 'Finishes fastest at <strong>4.62 s wall / 166.3 tok/s</strong> because 16 speculative draft nodes saturate Tensor Cores better than 4 real users.' },
        { cls: '', tag: 'LOWEST TTFT p95', title: 'p8 / p16 (fast-prefill ON)', body: 'Cuts TTFT p95 from <code>3.59 s</code> down to <strong>1.05–1.06 s</strong> via parallel W4A8/INT8 prefill, though wall time trails slightly (<code>5.61–5.62 s</code>).' },
        { cls: 'is-fail', tag: 'VRAM FLOOR VIOLATION', title: 'p1 + fast-prefill ON (290 MB Free)', body: 'Combining <code>DFlash-2</code> + <code>PASTree-16</code> buffers with the ~6.0 GB prefill workspace drops free VRAM to <strong>290 MB</strong> (fails 512 MB floor).' }
      ],
      8: [
        { cls: 'is-winner', tag: 'BATCHING OVERTAKES AT N = 8', title: 'p8 / p16 (fast-prefill ON)', body: 'Wall time drops from <code>9.16 s</code> to <strong>7.08–7.10 s</strong>, aggregate decode jumps to <strong>216.4–216.8 tok/s</strong>, and TTFT p95 plunges 3.77× (<code>7.88 s → 2.09 s</code>).' },
        { cls: '', tag: 'HEAD-OF-LINE QUEUEING', title: 'p1 (PASTree-16, fast-prefill OFF)', body: 'Requests 2 through 8 wait in line behind single-slot drafting, capping throughput at <code>167.7 tok/s</code> and inflating TTFT p95 to <code>7.88 s</code>.' },
        { cls: '', tag: 'HEADROOM CHECK', title: '1,322–1,328 MB Free VRAM', body: 'Auto-disabling per-slot drafting at <code>parallel &gt; 1</code> frees drafter memory so the <code>~6.0 GB</code> fast-prefill workspace fits comfortably.' }
      ],
      16: [
        { cls: 'is-winner', tag: 'DOMINATES EVERY AXIS AT N = 16', title: 'p16 (--parallel 16 --fast-prefill)', body: 'Cuts wall time <strong>1.83×</strong> (<code>18.38 → 10.04 s</code>), slashes TTFT p95 <strong>3.9×</strong> (<code>16.65 → 4.27 s</code>), hits <strong>306.1 tok/s</strong> (T=0.2: <code>299.7 tok/s</code>), and keeps <strong>1,322 MB</strong> free.' },
        { cls: '', tag: 'INT8 PREFILL BOOST', title: '1.66× Faster Delta Prefill', body: '<code>--fast-prefill</code> lifts delta prefill from <code>1,551 tok/s</code> (<code>p16 OFF</code>) to <strong>2,581 tok/s</strong> while reducing N=16 wall time from <code>12.17 s</code> to <code>10.04 s</code>.' },
        { cls: 'is-fail', tag: 'AVOID THIS COMBINATION', title: 'p1 + fast-prefill ON = 290 MB Free', body: 'Never stack <code>--fast-prefill</code> (~6.0 GB workspace) onto <code>--parallel 1</code> drafter buffers—and at N=16 it still takes <code>17.19 s</code> vs <code>10.04 s</code>.' }
      ]
    }[activeN];

    cardsEl.innerHTML = summaries
      .map(
        (c) => `
        <div class="crossover-card ${c.cls}">
          <div class="mono" style="font-size:10.5px; font-weight:700; color:${c.cls === 'is-fail' ? '#ff9c9c' : '#bff230'}; margin-bottom:4px;">${c.tag}</div>
          <div style="font-size:15px; font-weight:700; color:#fff; margin-bottom:6px;">${c.title}</div>
          <p class="muted-text" style="margin:0; font-size:13px;">${c.body}</p>
        </div>
      `
      )
      .join('');
  }

  document.querySelectorAll('[data-n]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeN = Number(btn.dataset.n);
      document.querySelectorAll('[data-n]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderCrossover();
    });
  });

  document.querySelectorAll('[data-xmetric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeXMetric = btn.dataset.xmetric;
      document.querySelectorAll('[data-xmetric]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderCrossover();
    });
  });
  renderCrossover();

  /* ------------------------------------------------------------------------
     9. SECTION 7: CPU CORE PARTITIONING VISUALIZER
     ------------------------------------------------------------------------ */
  const btnCpuUnpart = document.getElementById('btnCpuUnpart');
  const btnCpuPart = document.getElementById('btnCpuPart');
  const coreGrid = document.getElementById('coreGrid');

  function renderCpuMode(partitioned) {
    btnCpuPart.classList.toggle('is-active', partitioned);
    btnCpuPart.setAttribute('aria-pressed', String(partitioned));
    btnCpuUnpart.classList.toggle('is-active', !partitioned);
    btnCpuUnpart.setAttribute('aria-pressed', String(!partitioned));

    let html = '';
    for (let i = 0; i < 16; i++) {
      if (!partitioned) {
        html += `<div class="core-box core-contend">C${i}<br>W1+W2</div>`;
      } else {
        const isW1 = i < 8;
        html += `<div class="core-box ${isW1 ? 'core-w1' : 'core-w2'}">C${i}<br>${isW1 ? 'SVC A' : 'SVC B'}</div>`;
      }
    }
    coreGrid.innerHTML = html;

    const setVal = (id, text, good) => {
      const el = document.getElementById(id);
      el.textContent = text;
      el.className = 'pm-val ' + (good ? 'good' : 'bad');
    };

    setVal('cpuDecode', partitioned ? '263 tok/s (+81%)' : '145 tok/s', partitioned);
    setVal('cpuPrefill', partitioned ? '2,930 tok/s (+92%)' : '1,524 tok/s', partitioned);
    setVal('cpuWait', partitioned ? '1.4 ms (-99.95%)' : '2,743 ms stall', partitioned);
  }

  if (btnCpuPart && btnCpuUnpart) {
    btnCpuPart.addEventListener('click', () => renderCpuMode(true));
    btnCpuUnpart.addEventListener('click', () => renderCpuMode(false));
    renderCpuMode(true);
  }

  /* ------------------------------------------------------------------------
     10. STACK ADVISOR (SYNTHESIS CONFIGURATOR)
     ------------------------------------------------------------------------ */
  const advisorPresets = {
    sweetspot: {
      summary: 'Best all-around single-user setup on a 24 GB RTX 3090: <code>FROST3.5</code> (18.28 GB) keeps the entire <code>262,144</code>-token <code>INT8</code> KV cache and all 10,240 experts in VRAM with <code>DFlash-2</code> drafting and CPU vision.',
      metrics: [
        ['Quant Profile', 'FROST3.5 (~4.04 bpw)'],
        ['Peak / Free VRAM', '23,553 MB / ~569 MB'],
        ['Decode Throughput', '224–238 tok/s (189.6 @ 262K)'],
        ['Disk Spill', '0 B (Strict RAM/CPU)']
      ],
      flags: `# Qwen4-35B-A3B · Full 262K All-VRAM + DFlash-2 + CPU Vision
tundra-serve \\
  --model Qwen4-35B-A3B-FROST3.5.gguf \\
  --ctx-size 262144 --kv-type q8_0 \\
  --draft dflash2-q4_0-sel4.pack \\
  --ple-io ram --vision-device cpu \\
  --kv-archive-gb 8 --conversation-spill-mib 0 \\
  --vram-reserve-mib 512`
    },
    maxfidelity: {
      summary: 'Maximum quantization fidelity (<code>FROST4</code> GPTAQ: -25% flips vs <code>UD-IQ4_XS</code>, 0 flips @ <code>p≥0.90</code> holdout) with full 262K context unlocked by streaming cold KV pages to <code>2.58 GB</code> of pinned host RAM while keeping all 10,240 experts on GPU.',
      metrics: [
        ['Quant Profile', 'FROST4 GPTAQ (20.46 GB)'],
        ['Free VRAM / RAM', '~756 MB / 23.3 GB Host'],
        ['Decode / Prefill', '195.6–226.8 / 5,012–5,676 t/s'],
        ['1-Nat Main Flips', '94 (-25% vs UD-IQ4_XS)']
      ],
      flags: `# Qwen4-35B-A3B · FROST4 Max Fidelity + 262K Streamed Pinned-RAM KV
tundra-serve \\
  --model Qwen4-35B-A3B-FROST4-GPTAQ.gguf \\
  --ctx-size 262144 --kv-type q8_0 \\
  --kv-resident 65536 --vram-reserve-mib 512 \\
  --draft dflash2-q4_0-sel4.pack \\
  --ple-io ram --vision-device cpu \\
  --kv-archive-gb 8 --conversation-spill-mib 0`
    },
    agentburst: {
      summary: 'Optimal for <strong>N = 8–16 simultaneous agents/users</strong> (<code>Muse-Glimmer-1.5-30B</code>): paged <code>Q8</code> continuous batching disables per-slot drafting automatically so the <code>~6.0 GB</code> <code>--fast-prefill</code> INT8 workspace fits with <code>1,322 MB</code> free.',
      metrics: [
        ['Concurrency Mode', '--parallel 16 --fast-prefill'],
        ['Min Free VRAM', '1,322 MB (PASSES Floor)'],
        ['N=16 Agg / Wall', '306.1 tok/s · 10.04 s'],
        ['N=16 TTFT p95', '4.27 s (3.9× faster vs p1)']
      ],
      flags: `# Muse-Glimmer-1.5-30B · Multi-Agent Burst (N = 8..16)
tundra-serve \\
  --model Muse-Glimmer-1.5-30B.gguf \\
  --parallel 16 --kv-type q8_0 \\
  --fast-prefill \\
  --conversation-spill-mib 0 \\
  --vram-reserve-mib 512`
    },
    chatlow: {
      summary: 'Optimal for interactive <strong>N = 1–4</strong> sessions on <code>Muse-Glimmer-1.5-30B</code>: keep <code>--parallel 1</code> with <code>PASTree-16</code> (<code>τ=3.43</code>) and <strong>leave <code>--fast-prefill</code> OFF</strong> (saves 6.0 GB workspace, keeping <code>5,260 MB</code> free). Use pure temperature (<code>top_k=0, top_p=1.0, min_p=0</code>) to avoid the 4× serial sampling cliff!',
      metrics: [
        ['Speculation Mode', 'p1 + PASTree-16 (τ=3.43)'],
        ['Min Free VRAM', '5,260 MB (fast-prefill OFF)'],
        ['N=4 Wall / Agg', '4.62 s · 166.3 tok/s'],
        ['Sampling Rule', 'T=0 or top_p=1.0 (Gumbel-max)']
      ],
      flags: `# Muse-Glimmer-1.5-30B · Interactive Low-N (N = 1..4)
# IMPORTANT: keep --fast-prefill OFF with --parallel 1; avoid top_k/top_p/min_p!
tundra-serve \\
  --model Muse-Glimmer-1.5-30B.gguf \\
  --parallel 1 --kv-type q8_0 \\
  --pastree 16 \\
  --conversation-spill-mib 0 \\
  --vram-reserve-mib 512`
    }
  };

  function renderAdvisor(key) {
    const p = advisorPresets[key];
    document.getElementById('advSummary').innerHTML = p.summary;
    document.getElementById('advMetrics').innerHTML = p.metrics
      .map(
        ([lbl, val]) => `
        <div class="adv-metric">
          <div class="adv-metric-lbl">${lbl}</div>
          <div class="adv-metric-val">${val}</div>
        </div>
      `
      )
      .join('');
    document.getElementById('advCode').textContent = p.flags;
  }

  document.querySelectorAll('[data-adv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-adv]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderAdvisor(btn.dataset.adv);
    });
  });
  renderAdvisor('sweetspot');

  const btnCopy = document.getElementById('btnCopyFlags');
  if (btnCopy) {
    btnCopy.addEventListener('click', () => {
      const txt = document.getElementById('advCode').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => {
          btnCopy.textContent = 'Copied';
          setTimeout(() => { btnCopy.textContent = 'Copy Flags'; }, 1500);
        }).catch(() => {
          btnCopy.textContent = 'Selected';
        });
      }
    });
  }
})();
