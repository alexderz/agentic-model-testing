/* ==========================================================================
   Interactive Logic for Tundra RTX 3090 ELI5 Teaching Canvas
   ========================================================================== */

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // 0. Global "Grown-Up Specs" Toggle & Reading Progress Bar
  // --------------------------------------------------------------------------
  const nerdyToggle = document.getElementById('nerdyToggle');
  if (nerdyToggle) {
    nerdyToggle.addEventListener('click', () => {
      const active = document.body.classList.toggle('show-nerdy');
      nerdyToggle.setAttribute('aria-pressed', String(active));
      nerdyToggle.querySelector('span:last-child').innerHTML = active
        ? '<span class="specs-long">Grown-Up </span>Specs: ON'
        : '<span class="specs-long">Grown-Up </span>Specs: OFF';
    });
  }

  const progressFill = document.getElementById('progressFill');
  const chapterPills = Array.from(document.querySelectorAll('.chapter-pill'));
  const sections = chapterPills
    .map((pill) => document.querySelector(pill.getAttribute('href')))
    .filter(Boolean);

  function updateScrollProgress() {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
    if (progressFill) {
      progressFill.style.width = pct.toFixed(1) + '%';
    }
    let currentId = '';
    const offset = window.scrollY + 140;
    for (const sec of sections) {
      if (sec.offsetTop <= offset) {
        currentId = '#' + sec.id;
      }
    }
    chapterPills.forEach((pill) => {
      pill.classList.toggle('active', pill.getAttribute('href') === currentId);
    });
  }

  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  updateScrollProgress();

  // --------------------------------------------------------------------------
  // 1. TOY 1: Silicon Mismatch Pipeline Switcher
  // --------------------------------------------------------------------------
  const pipeSvgWrap = document.getElementById('pipeSvgWrap');
  const pocketVal = document.getElementById('pocketVal');
  const pocketBar = document.getElementById('pocketBar');
  const int8Val = document.getElementById('int8Val');
  const int8Bar = document.getElementById('int8Bar');
  const reuseVal = document.getElementById('reuseVal');
  const reuseBar = document.getElementById('reuseBar');
  const pipeStatus = document.getElementById('pipeStatus');
  const pipeExplain = document.getElementById('pipeExplain');
  const btnPipeOld = document.getElementById('btnPipeOld');
  const btnPipeFrost = document.getElementById('btnPipeFrost');

  function renderPipe(mode) {
    const isFrost = mode === 'frost';
    btnPipeOld.classList.toggle('active', !isFrost);
    btnPipeOld.classList.toggle('danger', !isFrost);
    btnPipeFrost.classList.toggle('active', isFrost);
    btnPipeFrost.classList.toggle('success', isFrost);

    if (!isFrost) {
      pipeSvgWrap.innerHTML = `
        <svg viewBox="0 0 460 190" role="img" aria-label="Traditional 4-bit GGUF unpacking to FP16 in registers, causing spills and leaving INT8 cores idle">
          <rect x="6" y="6" width="448" height="178" rx="14" fill="#fff1f2" stroke="#fda4af" stroke-width="2"/>
          <text x="230" y="28" text-anchor="middle" fill="#9f1239" font-weight="900" font-size="13">OLD WAY: Bulky Melt-to-FP16 Detour</text>

          <rect x="18" y="48" width="90" height="54" rx="10" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>
          <text x="63" y="72" text-anchor="middle" fill="#1e293b" font-weight="800" font-size="11">4-Bit Box</text>
          <text x="63" y="88" text-anchor="middle" fill="#64748b" font-size="9">GDDR6X</text>

          <path d="M 110 75 L 138 75" stroke="#e11d48" stroke-width="3" marker-end="none"/>
          <polygon points="138,70 148,75 138,80" fill="#e11d48"/>

          <rect x="150" y="42" width="132" height="66" rx="10" fill="#ffe4e6" stroke="#e11d48" stroke-width="2.5"/>
          <text x="216" y="64" text-anchor="middle" fill="#9f1239" font-weight="900" font-size="11">Unpack → FP16</text>
          <text x="216" y="80" text-anchor="middle" fill="#be123c" font-weight="700" font-size="9.5">Pockets overflow!</text>
          <text x="216" y="96" text-anchor="middle" fill="#be123c" font-weight="800" font-size="9">&gt;64 regs → Floor spill</text>

          <path d="M 284 75 L 312 75" stroke="#e11d48" stroke-width="3"/>
          <polygon points="312,70 322,75 312,80" fill="#e11d48"/>

          <rect x="324" y="46" width="116" height="44" rx="10" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
          <text x="382" y="66" text-anchor="middle" fill="#92400e" font-weight="800" font-size="11">FP16 Lane</text>
          <text x="382" y="80" text-anchor="middle" fill="#b45309" font-size="9">Slower detour</text>

          <rect x="324" y="102" width="116" height="58" rx="10" fill="#e2e8f0" stroke="#64748b" stroke-width="2" stroke-dasharray="5 3"/>
          <text x="382" y="126" text-anchor="middle" fill="#475569" font-weight="900" font-size="11">INT8 Cores</text>
          <text x="382" y="145" text-anchor="middle" fill="#64748b" font-weight="800" font-size="11">Zzz... Idle!</text>

          <text x="148" y="146" text-anchor="middle" fill="#9f1239" font-weight="800" font-size="10">3 penalties every inner loop!</text>
        </svg>
      `;
      pocketVal.textContent = '78 / 64 (SPILL!)';
      pocketBar.style.width = '100%';
      pocketBar.style.background = '#e11d48';
      int8Val.textContent = '0% (Snoozing!)';
      int8Bar.style.width = '6%';
      int8Bar.style.background = '#94a3b8';
      reuseVal.textContent = 'Low (Inflated FP16)';
      reuseBar.style.width = '28%';
      reuseBar.style.background = '#f59e0b';
      pipeStatus.className = 'status-pill bad';
      pipeStatus.textContent = 'SPILL WARNING: Pockets overflow onto slow floor!';
      pipeExplain.textContent =
        'Unpacking weights into FP16 burns extra pockets (registers), bloats intermediate tiles, and leaves Ampere’s turbo INT8 Tensor Cores sitting idle.';
    } else {
      pipeSvgWrap.innerHTML = `
        <svg viewBox="0 0 460 190" role="img" aria-label="Tundra FROST decoding in shared memory straight into K32 INT8 Tensor Cores with zero spills">
          <rect x="6" y="6" width="448" height="178" rx="14" fill="#ecfdf5" stroke="#6ee7b7" stroke-width="2"/>
          <text x="230" y="28" text-anchor="middle" fill="#065f46" font-weight="900" font-size="13">TUNDRA FROST: Direct Express to INT8 Cores!</text>

          <rect x="18" y="54" width="90" height="58" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2.5"/>
          <text x="63" y="78" text-anchor="middle" fill="#1e3a8a" font-weight="900" font-size="11">FROST Pack</text>
          <text x="63" y="95" text-anchor="middle" fill="#1d4ed8" font-weight="700" font-size="9">128 weights</text>

          <path d="M 110 83 L 138 83" stroke="#059669" stroke-width="3"/>
          <polygon points="138,78 148,83 138,88" fill="#059669"/>

          <rect x="150" y="48" width="132" height="70" rx="10" fill="#ffffff" stroke="#059669" stroke-width="2.5"/>
          <text x="216" y="70" text-anchor="middle" fill="#065f46" font-weight="900" font-size="11">Shared Bench</text>
          <text x="216" y="86" text-anchor="middle" fill="#047857" font-weight="700" font-size="9.5">Sticker decode</text>
          <text x="216" y="103" text-anchor="middle" fill="#2563eb" font-weight="800" font-size="9">16 rows reuse 2×!</text>

          <path d="M 284 83 L 312 83" stroke="#059669" stroke-width="3"/>
          <polygon points="312,78 322,83 312,88" fill="#059669"/>

          <rect x="324" y="46" width="116" height="74" rx="10" fill="#10b981" stroke="#1e293b" stroke-width="2.5"/>
          <text x="382" y="74" text-anchor="middle" fill="#ffffff" font-weight="900" font-size="12">K32 INT8</text>
          <text x="382" y="92" text-anchor="middle" fill="#ecfdf5" font-weight="800" font-size="10">Tensor Cores!</text>
          <text x="382" y="108" text-anchor="middle" fill="#fef08a" font-weight="900" font-size="9.5">FULL SPEED ★</text>

          <rect x="52" y="136" width="356" height="32" rx="8" fill="#d1fae5" stroke="#059669" stroke-width="1.5"/>
          <text x="230" y="156" text-anchor="middle" fill="#065f46" font-weight="900" font-size="10.5">≤ 64 pockets/worker • ZERO floor spills • Full warp residency!</text>
        </svg>
      `;
      pocketVal.textContent = '≤ 64 / 64 (ZERO SPILLS!)';
      pocketBar.style.width = '78%';
      pocketBar.style.background = '#10b981';
      int8Val.textContent = '100% Native K32 INT8!';
      int8Bar.style.width = '100%';
      int8Bar.style.background = '#2563eb';
      reuseVal.textContent = '2× Reuse (16-row tile)';
      reuseBar.style.width = '96%';
      reuseBar.style.background = '#10b981';
      pipeStatus.className = 'status-pill good';
      pipeStatus.textContent = 'SMOOTH SAILING: Zero spills + native INT8 Tensor Cores!';
      pipeExplain.textContent =
        'FROST decodes compact sticker tables right in fast shared memory, feeds K32 INT8 Tensor Cores directly, and reuses each unpacked tile twice across 16 prompt rows.';
    }
  }

  btnPipeOld.addEventListener('click', () => renderPipe('old'));
  btnPipeFrost.addEventListener('click', () => renderPipe('frost'));
  renderPipe('old');

  // --------------------------------------------------------------------------
  // 2. TOY 2: FROST Block Inspector & Free Sign-Bit Codebook Switcher
  // --------------------------------------------------------------------------
  const frostButtons = Array.from(document.querySelectorAll('[data-frost]'));
  const frostSummary = document.getElementById('frostSummary');
  const frostVisual = document.getElementById('frostVisual');
  const btnFlipBank = document.getElementById('btnFlipBank');
  const bankCaption = document.getElementById('bankCaption');
  const stickerStrip = document.getElementById('stickerStrip');
  let bankIndex = 0;

  const bankStickers = [
    ['-0.82', '-0.41', '-0.15', '+0.04', '+0.28', '+0.67'],
    ['-1.15', '-0.58', '-0.09', '+0.12', '+0.53', '+1.08']
  ];

  function renderFrost(type) {
    frostButtons.forEach((btn) => {
      const isMatch = btn.dataset.frost === type;
      btn.classList.toggle('active', isMatch);
      btn.classList.toggle('success', isMatch && type === 'f35');
    });

    if (type === 'f3') {
      frostSummary.innerHTML =
        'FROST3 (<code class="chip">GGUF type 160</code>): <strong>60 bytes</strong> for 128 weights = <strong>3.75 bits per weight</strong> (Smallest backpack fit!)';
      frostVisual.innerHTML = `
        <div class="byte-bar-wrap">
          <div class="byte-bar" aria-label="FROST3 60-byte breakdown: 2 bytes scale, 10 bytes table IDs, 48 bytes 3-bit stickers">
            <div class="byte-seg seg-scale" style="flex: 10;">2 B<br><small>Scale+Bit</small></div>
            <div class="byte-seg seg-index" style="flex: 22;">10 B<br><small>16×5b Tables</small></div>
            <div class="byte-seg seg-weights" style="flex: 68;">48 B<br><small>128 × 3-bit Sticker Lookups</small></div>
          </div>
        </div>
        <div class="frost-cards">
          <div class="mini-card">
            <h4>2 Bytes: Size Tag + Secret Switch</h4>
            <p>One FP16 scale for all 128 weights. Its sign bit picks Sticker Book Bank 0 or 1 for free!</p>
          </div>
          <div class="mini-card">
            <h4>10 Bytes: 16 Mini-Group Pages</h4>
            <p>16 groups of 8 weights each get a 5-bit page number (<code>16 × 5 / 8 = 10 B</code>).</p>
          </div>
          <div class="mini-card">
            <h4>48 Bytes: 128 Tiny Stickers</h4>
            <p>Each weight stores a tiny 3-bit sticker index (<code>128 × 3 / 8 = 48 B</code>). Total: <code>2+10+48 = 60 B</code>!</p>
          </div>
        </div>
      `;
    } else if (type === 'f4') {
      frostSummary.innerHTML =
        'FROST4 (<code class="chip">GGUF type 161</code>): <strong>74 bytes</strong> for 128 weights = <strong>4.625 bits per weight</strong> (Crispest accuracy!)';
      frostVisual.innerHTML = `
        <div class="byte-bar-wrap">
          <div class="byte-bar" aria-label="FROST4 74-byte breakdown: 2 bytes scale, 8 bytes table IDs, 64 bytes signed 4-bit weights">
            <div class="byte-seg seg-scale" style="flex: 9;">2 B<br><small>Scale+Bit</small></div>
            <div class="byte-seg seg-index" style="flex: 18;">8 B<br><small>16×4b Tables</small></div>
            <div class="byte-seg seg-weights" style="flex: 73;">64 B<br><small>128 × Signed 4-bit Values</small></div>
          </div>
        </div>
        <div class="frost-cards">
          <div class="mini-card">
            <h4>2 Bytes: Size Tag + Secret Switch</h4>
            <p>Same clever FP16 scale whose sign bit flips between dual learned codebook banks.</p>
          </div>
          <div class="mini-card">
            <h4>8 Bytes: 16 Mini-Group Pages</h4>
            <p>16 groups of 8 weights each get a 4-bit codebook table index (<code>16 × 4 / 8 = 8 B</code>).</p>
          </div>
          <div class="mini-card">
            <h4>64 Bytes: 128 Crisp 4-Bit Numbers</h4>
            <p>Every weight gets a signed 4-bit value (<code>128 × 4 / 8 = 64 B</code>). Total: <code>2+8+64 = 74 B</code>!</p>
          </div>
        </div>
      `;
    } else {
      frostSummary.innerHTML =
        'FROST3.5 (~<strong>4.04 bits per routed weight</strong>): The Genius Asymmetric Mix — spend extra ink ONLY where smudges spread!';
      frostVisual.innerHTML = `
        <div class="asymmetric-flow">
          <div class="asym-node">
            <span class="lane-tag">Step 1: Gate</span>
            <h4 style="margin: 4px 0;">FROST3 (3.75 bpw)</h4>
            <p style="font-size: 0.78rem; color: var(--ink-muted); margin: 0;">Tiny errors stay private inside this helper's notebook.</p>
          </div>
          <div class="asym-node">
            <span class="lane-tag">Step 2: Up</span>
            <h4 style="margin: 4px 0;">FROST3 (3.75 bpw)</h4>
            <p style="font-size: 0.78rem; color: var(--ink-muted); margin: 0;">Also stays inside the helper's scratch work!</p>
          </div>
          <div class="asym-node boosted">
            <span class="lane-tag" style="background: var(--frost); color: #fff;">Step 3: Down ★</span>
            <h4 style="margin: 4px 0; color: var(--frost-dark);">FROST4 (4.625 bpw)</h4>
            <p style="font-size: 0.78rem; color: #1e3a8a; margin: 0;"><strong>+0.875 bpw boost!</strong> Writes onto the shared whiteboard.</p>
          </div>
          <div class="asym-node stream">
            <span class="lane-tag" style="background: var(--mint); color: #fff;">Shared Board</span>
            <h4 style="margin: 4px 0; color: #065f46;">Residual Stream</h4>
            <p style="font-size: 0.78rem; color: #065f46; margin: 0;">Every next floor copies this! Only ~0.29 bpw avg cost!</p>
          </div>
        </div>
      `;
    }
  }

  frostButtons.forEach((btn) => {
    btn.addEventListener('click', () => renderFrost(btn.dataset.frost));
  });

  btnFlipBank.addEventListener('click', () => {
    bankIndex = bankIndex === 0 ? 1 : 0;
    bankCaption.innerHTML =
      bankIndex === 0
        ? 'Sign bit = <b>0 (+)</b> → Reading from <b>Sticker Book Bank 0</b> (costs 0 extra bits!)'
        : 'Sign bit = <b>1 (−)</b> → Flipped to <b>Sticker Book Bank 1</b> (2× richer patterns for FREE!)';
    stickerStrip.innerHTML = bankStickers[bankIndex]
      .map(
        (val) =>
          `<span class="sticker-chip ${bankIndex === 1 ? 'bank-b' : ''}">${val}</span>`
      )
      .join('');
  });

  renderFrost('f35');

  // --------------------------------------------------------------------------
  // 3. TOY 3: The Great Spelling Bee (Worked Example 1)
  // --------------------------------------------------------------------------
  const beeModels = [
    {
      id: 'frost4',
      name: 'FROST4 (GPTAQ)',
      size: '20.46 GB shard',
      color: '#10b981',
      mainFlips: 94,
      main90: 9,
      mainTv: '0.03309',
      mainCvar: '0.4259',
      holdFlips: 17,
      hold90: 0,
      holdTv: '0.03101',
      holdCvar: '0.3968',
      verdict:
        'CHAMPION ACCURACY! FROST4 cuts confident word flips by 25% compared to UD-IQ4_XS (94 vs 125 main; 17 vs 22 holdout) and had ZERO flips where the teacher was 90%+ sure on the surprise holdout quiz!'
    },
    {
      id: 'udiq4',
      name: 'UD-IQ4_XS (Old 4-bit)',
      size: '19.11 GB shard',
      color: '#64748b',
      mainFlips: 125,
      main90: 12,
      mainTv: '0.03637',
      mainCvar: '0.4761',
      holdFlips: 22,
      hold90: 2,
      holdTv: '0.03342',
      holdCvar: '0.4455',
      verdict:
        'Strong conventional 4-bit GGUF baseline — yet FROST4 beats it by 25% fewer confident flips and lower worst-1% tail drift (0.4259 vs 0.4761), while FROST3.5 is 0.83 GB smaller to unlock full 262K all-VRAM context!'
    },
    {
      id: 'frost35',
      name: 'FROST3.5 (Sweet Spot ★)',
      size: '18.28 GB shard',
      color: '#2563eb',
      mainFlips: 162,
      main90: 11,
      mainTv: '—',
      mainCvar: '0.4973',
      holdFlips: 31,
      hold90: 3,
      holdTv: '—',
      holdCvar: '0.4878',
      verdict:
        'PRACTICAL SWEET SPOT! Cuts confident flips by 35% vs IQ3_S (162 vs 248) and 47% vs IQ3_XXS (162 vs 305), AND saves 0.83 GB under UD-IQ4_XS — the exact room needed to fit a 262,144-word notepad on a 24 GB RTX 3090!'
    },
    {
      id: 'frost3',
      name: 'FROST3 (Compact)',
      size: '17.18 GB shard',
      color: '#0284c7',
      mainFlips: 194,
      main90: 17,
      mainTv: '—',
      mainCvar: '0.5535',
      holdFlips: 39,
      hold90: 4,
      holdTv: '—',
      holdCvar: '0.5127',
      verdict:
        'Super tiny 17.18 GB backpack fit! Still beats conventional 3-bit IQ3_S (248) and IQ3_XXS (305) by a wide margin while leaving ~1,745 MB of free VRAM at 262K context.'
    },
    {
      id: 'iq3s',
      name: 'IQ3_S (Old 3-bit)',
      size: 'Conventional 3-bit',
      color: '#f59e0b',
      mainFlips: 248,
      main90: null,
      mainTv: '—',
      mainCvar: '—',
      holdFlips: null,
      hold90: null,
      holdTv: '—',
      holdCvar: '—',
      verdict:
        'Conventional 3-bit baseline makes 248 confident main flips — FROST3.5 cuts those big oopsies by 35%!'
    },
    {
      id: 'iq3xxs',
      name: 'IQ3_XXS (Old Tiny 3-bit)',
      size: 'Conventional 3-bit',
      color: '#e11d48',
      mainFlips: 305,
      main90: null,
      mainTv: '—',
      mainCvar: '—',
      holdFlips: null,
      hold90: null,
      holdTv: '—',
      holdCvar: '—',
      verdict:
        'Conventional tiny 3-bit makes 305 confident main flips — FROST3.5 cuts those mistakes nearly in half (47% fewer)!'
    }
  ];

  const beeList = document.getElementById('beeList');
  const beeDetail = document.getElementById('beeDetail');
  const btnQuizMain = document.getElementById('btnQuizMain');
  const btnQuizHoldout = document.getElementById('btnQuizHoldout');
  let activeQuiz = 'main';
  let selectedBeeId = 'frost4';

  function renderBee() {
    btnQuizMain.classList.toggle('active', activeQuiz === 'main');
    btnQuizHoldout.classList.toggle('active', activeQuiz === 'holdout');

    const visible =
      activeQuiz === 'main'
        ? beeModels
        : beeModels.filter((m) => m.holdFlips !== null);

    if (!visible.some((m) => m.id === selectedBeeId)) {
      selectedBeeId = visible[0].id;
    }

    const maxVal = activeQuiz === 'main' ? 305 : 42;

    beeList.innerHTML = visible
      .map((m) => {
        const flips = activeQuiz === 'main' ? m.mainFlips : m.holdFlips;
        const p90 = activeQuiz === 'main' ? m.main90 : m.hold90;
        const pct = Math.max(8, (flips / maxVal) * 100);
        const extra = p90 !== null ? ` (${p90} at ≥90%)` : '';
        return `
          <div class="bee-row ${m.id === selectedBeeId ? 'selected' : ''}" data-bee="${m.id}" role="button" tabindex="0">
            <div class="bee-label">
              <strong>${m.name}</strong>
              <small>${m.size}</small>
            </div>
            <div class="bee-track">
              <div class="bee-fill" style="width: ${pct.toFixed(1)}%; background: ${m.color};"></div>
            </div>
            <div class="bee-val">${flips} flips<span style="font-size:0.74rem; font-weight:700; color: var(--ink-muted);">${extra}</span></div>
          </div>
        `;
      })
      .join('');

    const chosen = visible.find((m) => m.id === selectedBeeId) || visible[0];
    const cvar = activeQuiz === 'main' ? chosen.mainCvar : chosen.holdCvar;
    const tv = activeQuiz === 'main' ? chosen.mainTv : chosen.holdTv;
    const metricsLine =
      cvar !== '—'
        ? `<div style="margin-top:6px; font-size:0.82rem; font-weight:700; color:#78350f;">Worst-1% Stumble (CVaR 1%): <code>${cvar}</code>${tv !== '—' ? ` • Mean TV Drift: <code>${tv}</code>` : ''}</div>`
        : '';

    beeDetail.innerHTML = `<strong>${chosen.name}:</strong> ${chosen.verdict}${metricsLine}`;

    beeList.querySelectorAll('.bee-row').forEach((row) => {
      const pick = () => {
        selectedBeeId = row.dataset.bee;
        renderBee();
      };
      row.addEventListener('click', pick);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
    });
  }

  btnQuizMain.addEventListener('click', () => {
    activeQuiz = 'main';
    renderBee();
  });
  btnQuizHoldout.addEventListener('click', () => {
    activeQuiz = 'holdout';
    renderBee();
  });
  renderBee();

  // --------------------------------------------------------------------------
  // 4. TOY 4: 24 GB Backpack Packer + Archive Animation (Worked Example 2)
  // --------------------------------------------------------------------------
  const packData = {
    f3: {
      title: 'FROST3 (17.18 GB) — 262,144-Word All-GPU Fit',
      safe: true,
      badge: 'SUPER SAFE: ~1,745 MB free (≥ 512 MB)',
      peakText: 'Peak: 22,377 MB / 24,122 MB',
      wPct: 71.2,
      kvPct: 18.5,
      dPct: 3.1,
      explain:
        'Leaves tons of breathing room (~1,745 MB free) with a full 262,144-word INT8 notepad — and can even squeeze 229,376 words in FP16 KV (24,169 MB)!',
      gpuTier: 'All 10,240 experts (17.18 GB) + Q8_0 + full 262K INT8 KV + DFlash-2 (212 MB).',
      ramTier: '10.73 GB IQ4_NL N-gram table in Host RAM (--ple-io ram). Zero SSD spill!'
    },
    f35: {
      title: 'FROST3.5 (18.28 GB) — 262,144-Word All-GPU Sweet Spot ★',
      safe: true,
      badge: 'SAFE: ~569 MB free at 262K (~1,052 MB at 21K)',
      peakText: 'Peak: 23,553 MB / 24,122 MB',
      wPct: 75.8,
      kvPct: 18.8,
      dPct: 3.0,
      explain:
        'Fits the ENTIRE 262,144-word INT8 notepad on the GPU! Even after reading 261,888 tokens, it still writes at 189.6 tok/s (224–238 tok/s on shorter chats)!',
      gpuTier: 'All 10,240 experts (18.28 GB) + Q8_0 + full 262K INT8 KV + DFlash-2 (212 MB).',
      ramTier: '10.73 GB N-gram table in RAM (~19.6 GB total host RAM during 21K workloads). Zero SSD!'
    },
    f4bad: {
      title: 'FROST4 Naive All-GPU (20.46 GB + 131K KV) — OOPS!',
      safe: false,
      badge: 'FAILS FLOOR: Only ~304 MB free (< 512 MB!)',
      peakText: 'Peak: 24,285 MB / 24,122 MB (Too Tight!)',
      wPct: 84.8,
      kvPct: 12.2,
      dPct: 3.0,
      explain:
        'Even at half the notepad (131,072 words), naive all-VRAM placement leaves only ~304 MB free — violating the 512 MB safety floor and risking OOM crashes!',
      gpuTier: 'Overstuffed! Weights (20.46 GB) + 131K KV squeeze past the 512 MB safety buffer.',
      ramTier: '10.73 GB N-gram table in RAM — but older KV pages are NOT being streamed yet!'
    },
    f4stream: {
      title: 'FROST4 + Pinned-RAM Streamed KV (--kv-resident 65536)',
      safe: true,
      badge: 'SAFE: ~756 MB free (Full 262K Unlocked!)',
      peakText: 'Peak: ~23,366 MB / 24,122 MB',
      wPct: 84.8,
      kvPct: 9.0,
      dPct: 3.0,
      explain:
        'Tundra keeps ALL 10,240 experts pinned on the GPU, keeps a hot ~990 MB notepad window in VRAM, and streams older pages to 2.58 GB pinned RAM! Result: full 262,144 words + 195.6–226.8 tok/s decode (5,012–5,676 tok/s prefill)!',
      gpuTier: 'All 10,240 experts stay on GPU (never evicted!) + ~990 MB hot KV + DFlash-2. (Can briefly borrow cache during giant prefills!)',
      ramTier: '10.73 GB N-grams + 2.58 GB cudaHostAlloc pinned KV stream (~23.3 GB total host RAM, 0 SSD).'
    }
  };

  const packButtons = Array.from(document.querySelectorAll('[data-pack]'));
  const packTitle = document.getElementById('packTitle');
  const packBadge = document.getElementById('packBadge');
  const packPeakText = document.getElementById('packPeakText');
  const segWeights = document.getElementById('segWeights');
  const segKv = document.getElementById('segKv');
  const segDraft = document.getElementById('segDraft');
  const packExplain = document.getElementById('packExplain');
  const tierGpuText = document.getElementById('tierGpuText');
  const tierRamText = document.getElementById('tierRamText');

  function renderPack(key) {
    const p = packData[key];
    packButtons.forEach((b) => {
      const match = b.dataset.pack === key;
      b.classList.toggle('active', match);
      b.classList.toggle('success', match && p.safe);
      b.classList.toggle('danger', match && !p.safe);
    });

    packTitle.textContent = p.title;
    packBadge.className = 'status-pill ' + (p.safe ? 'good' : 'bad');
    packBadge.textContent = p.badge;
    packPeakText.textContent = p.peakText;
    segWeights.style.width = p.wPct + '%';
    segKv.style.width = p.kvPct + '%';
    segDraft.style.width = p.dPct + '%';
    packExplain.textContent = p.explain;
    tierGpuText.textContent = p.gpuTier;
    tierRamText.textContent = p.ramTier;
  }

  packButtons.forEach((btn) => {
    btn.addEventListener('click', () => renderPack(btn.dataset.pack));
  });
  renderPack('f35');

  // Mini Archive Button feedback
  const btnArchiveAnim = document.getElementById('btnArchiveAnim');
  const archPark = document.getElementById('archPark');
  const archRestore = document.getElementById('archRestore');
  const archTtft = document.getElementById('archTtft');
  let archiveState = 0;

  btnArchiveAnim.addEventListener('click', () => {
    archiveState = (archiveState + 1) % 2;
    if (archiveState === 1) {
      btnArchiveAnim.textContent = 'Chat Restored in 19.3 ms! (Click Again)';
      archPark.textContent = 'Parked: 60.4 ms';
      archRestore.textContent = 'Back: 19.3 ms!';
      archTtft.textContent = '0.215 s (4.2×!)';
    } else {
      btnArchiveAnim.textContent = 'Test Chat Switch!';
      archPark.textContent = '60.4 ms';
      archRestore.textContent = '19.3 ms';
      archTtft.textContent = '0.215 s';
    }
  });

  // --------------------------------------------------------------------------
  // 5. TOY 5: Guessing Tree & top_p Sampling Trap
  // --------------------------------------------------------------------------
  const guessButtons = Array.from(document.querySelectorAll('[data-guess]'));
  const guessSvgWrap = document.getElementById('guessSvgWrap');
  const guessSpeed = document.getElementById('guessSpeed');
  const guessSub = document.getElementById('guessSub');
  const guessBadge = document.getElementById('guessBadge');
  const guessExplain = document.getElementById('guessExplain');
  const trapControlWrap = document.getElementById('trapControlWrap');
  const btnTrapToggle = document.getElementById('btnTrapToggle');
  const trapBtnLabel = document.getElementById('trapBtnLabel');

  let guessMode = 'pastree';
  let trapOn = false;

  function renderGuess() {
    guessButtons.forEach((b) => {
      const m = b.dataset.guess === guessMode;
      b.classList.toggle('active', m);
      b.classList.toggle('plum', m);
    });

    const showTrapBtn = guessMode === 'pastree';
    trapControlWrap.style.display = showTrapBtn ? 'block' : 'none';
    btnTrapToggle.setAttribute('aria-pressed', String(trapOn));
    trapBtnLabel.textContent = trapOn
      ? 'top_p = 0.95 IS ON! (Click to Fix)'
      : 'Turn ON top_p = 0.95 Filter';

    if (guessMode === 'plain') {
      guessSpeed.className = 'speedo-big';
      guessSpeed.textContent = '172–181 tok/s';
      guessSub.textContent = '1 word per bookshelf trip (Memory-bandwidth bound)';
      guessBadge.className = 'status-pill warn';
      guessBadge.textContent = 'SLOWED BY BELT: Tensor Cores waiting on GDDR6X';
      guessExplain.textContent =
        'Fetching ~3B active weights just to write 1 word leaves Ampere’s Tensor Cores mostly idle. Plain decode sits at 176.6 tok/s (FROST3.5) / 172.3 tok/s (FROST4).';
      guessSvgWrap.innerHTML = `
        <svg viewBox="0 0 420 185" role="img" aria-label="Plain decoding generating one single token per trip">
          <rect x="6" y="6" width="408" height="173" rx="12" fill="#fffbeb" stroke="#fde68a" stroke-width="2"/>
          <text x="210" y="28" text-anchor="middle" fill="#92400e" font-weight="900" font-size="13">Plain Decode: 1 Word Per Bookshelf Trip</text>
          <circle cx="80" cy="96" r="22" fill="#f59e0b" stroke="#1e293b" stroke-width="2.5"/>
          <text x="80" y="100" text-anchor="middle" fill="#fff" font-weight="900" font-size="11">Prompt</text>
          <line x1="104" y1="96" x2="180" y2="96" stroke="#1e293b" stroke-width="3" stroke-dasharray="6 4"/>
          <circle cx="206" cy="96" r="24" fill="#10b981" stroke="#1e293b" stroke-width="2.5"/>
          <text x="206" y="100" text-anchor="middle" fill="#fff" font-weight="900" font-size="11">1 word</text>
          <rect x="255" y="72" width="140" height="48" rx="10" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3"/>
          <text x="325" y="93" text-anchor="middle" fill="#475569" font-weight="800" font-size="10">Tensor Cores</text>
          <text x="325" y="109" text-anchor="middle" fill="#64748b" font-weight="700" font-size="9.5">Waiting on memory...</text>
          <text x="210" y="156" text-anchor="middle" fill="#92400e" font-weight="800" font-size="10.5">τ = 1.00 word checked per 3B-weight read</text>
        </svg>
      `;
    } else if (guessMode === 'dflash') {
      guessSpeed.className = 'speedo-big';
      guessSpeed.textContent = '238.2 tok/s';
      guessSub.textContent = 'FROST3.5 + DFlash-2 (212 MB buddy • Bit-exact at T=0!)';
      guessBadge.className = 'status-pill good';
      guessBadge.textContent = 'LOSSLESS TURBO: Exact same words as plain T=0!';
      guessExplain.textContent =
        'Tiny 212 MB DFlash-2 guesses a short chain of upcoming words, and the 35B brain verifies them all in ONE pass! FROST3.5 leaps 176.6 → 238.2 tok/s (230.4 at T=0.8); FROST4 lifts 172.3 → 186.6 (T=0) and 207.5 tok/s (T=0.8).';
      guessSvgWrap.innerHTML = `
        <svg viewBox="0 0 420 185" role="img" aria-label="DFlash-2 linear chain guessing multiple tokens verified in one batch">
          <rect x="6" y="6" width="408" height="173" rx="12" fill="#eef7ff" stroke="#93c5fd" stroke-width="2"/>
          <text x="210" y="28" text-anchor="middle" fill="#1e3a8a" font-weight="900" font-size="13">DFlash-2 Buddy: Linear Chain Verified in 1 Pass!</text>
          <line x1="62" y1="92" x2="354" y2="92" stroke="#2563eb" stroke-width="4"/>
          <circle cx="62" cy="92" r="20" fill="#2563eb" stroke="#1e293b" stroke-width="2.5"/>
          <text x="62" y="96" text-anchor="middle" fill="#fff" font-weight="900" font-size="10">Start</text>
          <circle cx="145" cy="92" r="20" fill="#10b981" stroke="#1e293b" stroke-width="2.5"/>
          <text x="145" y="96" text-anchor="middle" fill="#fff" font-weight="900" font-size="10">✓ #1</text>
          <circle cx="228" cy="92" r="20" fill="#10b981" stroke="#1e293b" stroke-width="2.5"/>
          <text x="228" y="96" text-anchor="middle" fill="#fff" font-weight="900" font-size="10">✓ #2</text>
          <circle cx="311" cy="92" r="20" fill="#10b981" stroke="#1e293b" stroke-width="2.5"/>
          <text x="311" y="96" text-anchor="middle" fill="#fff" font-weight="900" font-size="10">✓ #3</text>
          <circle cx="376" cy="92" r="16" fill="#fda4af" stroke="#e11d48" stroke-width="2"/>
          <text x="376" y="96" text-anchor="middle" fill="#9f1239" font-weight="900" font-size="10">✗</text>
          <text x="210" y="142" text-anchor="middle" fill="#1e3a8a" font-weight="800" font-size="10.5">100% bit-for-bit identical at T=0 (36 prompt pairs / 1,920 tokens)</text>
          <text x="210" y="160" text-anchor="middle" fill="#475569" font-weight="700" font-size="9.5">Linear chain limit: one wrong guess discards later tokens</text>
        </svg>
      `;
    } else if (!trapOn) {
      guessSpeed.className = 'speedo-big';
      guessSpeed.textContent = '~167 tok/s';
      guessSub.textContent = 'PASTree-16 • τ = 3.43 (+10.6% short, +39.6% post-23K!)';
      guessBadge.className = 'status-pill good';
      guessBadge.textContent = 'GRAPH MODE ON: Fused GPU Gumbel-Max Active!';
      guessExplain.textContent =
        'Greedy (T=0) and pure-temperature (top_k=0, top_p=1.0, min_p=0.0) run inside the CUDA graph! All 16 tree branches verify in ONE pass (τ lifts from 3.10 → 3.43). Now try clicking the top_p trap button above!';
      guessSvgWrap.innerHTML = `
        <svg viewBox="0 0 420 185" role="img" aria-label="PASTree-16 16-node probability tree with green accepted path">
          <rect x="6" y="6" width="408" height="173" rx="12" fill="#f5f3ff" stroke="#c4b5fd" stroke-width="2"/>
          <text x="210" y="25" text-anchor="middle" fill="#5b21b6" font-weight="900" font-size="12.5">PASTree-16: 16-Branch Tree Checked All at Once!</text>
          <!-- Tree Edges -->
          <g stroke="#cbd5e1" stroke-width="2">
            <line x1="50" y1="95" x2="128" y2="55"/>
            <line x1="50" y1="95" x2="128" y2="95"/>
            <line x1="50" y1="95" x2="128" y2="135"/>
            <line x1="128" y1="55" x2="215" y2="42"/>
            <line x1="128" y1="55" x2="215" y2="70"/>
            <line x1="128" y1="95" x2="215" y2="98"/>
            <line x1="128" y1="135" x2="215" y2="124"/>
            <line x1="128" y1="135" x2="215" y2="150"/>
            <line x1="215" y1="42" x2="305" y2="38"/>
            <line x1="215" y1="70" x2="305" y2="66"/>
            <line x1="215" y1="98" x2="305" y2="95"/>
            <line x1="215" y1="124" x2="305" y2="124"/>
            <line x1="215" y1="150" x2="305" y2="152"/>
            <line x1="305" y1="66" x2="378" y2="66"/>
            <line x1="305" y1="95" x2="378" y2="95"/>
          </g>
          <!-- Winning Green Path -->
          <polyline points="50,95 128,55 215,70 305,66 378,66" fill="none" stroke="#10b981" stroke-width="4.5" stroke-linecap="round"/>
          <!-- Pruned Nodes -->
          <g fill="#e2e8f0" stroke="#64748b" stroke-width="1.5">
            <circle cx="128" cy="95" r="9"/><circle cx="128" cy="135" r="9"/>
            <circle cx="215" cy="42" r="9"/><circle cx="215" cy="98" r="9"/><circle cx="215" cy="124" r="9"/><circle cx="215" cy="150" r="9"/>
            <circle cx="305" cy="38" r="9"/><circle cx="305" cy="95" r="9"/><circle cx="305" cy="124" r="9"/><circle cx="305" cy="152" r="9"/>
            <circle cx="378" cy="95" r="9"/>
          </g>
          <!-- Accepted Green Nodes -->
          <g fill="#10b981" stroke="#1e293b" stroke-width="2">
            <circle cx="50" cy="95" r="13" fill="#7c3aed"/>
            <circle cx="128" cy="55" r="11"/>
            <circle cx="215" cy="70" r="11"/>
            <circle cx="305" cy="66" r="11"/>
            <circle cx="378" cy="66" r="11"/>
          </g>
          <text x="50" y="99" text-anchor="middle" fill="#fff" font-weight="900" font-size="9">Go</text>
          <text x="210" y="172" text-anchor="middle" fill="#065f46" font-weight="900" font-size="10.5">16 branches verified simultaneously → τ = 3.43 accepted!</text>
        </svg>
      `;
    } else {
      guessSpeed.className = 'speedo-big collapsed';
      guessSpeed.textContent = '~41 tok/s!';
      guessSub.textContent = '4× SPEED CLIFF! Dropped silently to serial mode (τ = 1)';
      guessBadge.className = 'status-pill bad';
      guessBadge.textContent = 'TRAP TRIPPED: top_p < 1.0 broke the CUDA Graph!';
      guessExplain.textContent =
        'Oh no! Turning on top_p = 0.95 (or top_k > 0 or min_p > 0) forces probability truncation across the 16 branches, breaking GPU Gumbel-max and collapsing from ~167 tok/s down to ~41 tok/s!';
      guessSvgWrap.innerHTML = `
        <svg viewBox="0 0 420 185" role="img" aria-label="Sampling trap triggered: 16-branch tree collapsed to single serial node at 41 tokens per second">
          <rect x="6" y="6" width="408" height="173" rx="12" fill="#fff1f2" stroke="#f43f5e" stroke-width="2.5"/>
          <text x="210" y="28" text-anchor="middle" fill="#9f1239" font-weight="900" font-size="13">WHOOPS! top_p = 0.95 Tripped the 4× Trapdoor!</text>
          <circle cx="84" cy="94" r="22" fill="#e11d48" stroke="#1e293b" stroke-width="2.5"/>
          <text x="84" y="98" text-anchor="middle" fill="#fff" font-weight="900" font-size="11">τ = 1</text>
          <rect x="134" y="54" width="260" height="80" rx="12" fill="#ffe4e6" stroke="#e11d48" stroke-width="2" stroke-dasharray="5 4"/>
          <text x="264" y="84" text-anchor="middle" fill="#9f1239" font-weight="900" font-size="12">16-Branch Tree DISABLED!</text>
          <text x="264" y="104" text-anchor="middle" fill="#be123c" font-weight="700" font-size="10.5">Silently fell back to serial mode (~41 tok/s)</text>
          <text x="264" y="122" text-anchor="middle" fill="#9f1239" font-weight="800" font-size="10">Fix: use T=0 OR top_k=0, top_p=1.0, min_p=0.0</text>
          <text x="210" y="162" text-anchor="middle" fill="#9f1239" font-weight="900" font-size="10.5">Same GPU + same weights — 4× slower just from one filter knob!</text>
        </svg>
      `;
    }
  }

  guessButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      guessMode = btn.dataset.guess;
      if (guessMode !== 'pastree') trapOn = false;
      renderGuess();
    });
  });

  btnTrapToggle.addEventListener('click', () => {
    trapOn = !trapOn;
    renderGuess();
  });

  renderGuess();

  // --------------------------------------------------------------------------
  // 6. TOY 6: Checkout Lane Crossover (Worked Example 3)
  // --------------------------------------------------------------------------
  const laneRows = [
    {
      name: 'p1 (PASTree-16, fast-pp OFF)',
      vram: '5,260 MB free',
      prefill: '1,381 tok/s',
      fail: false,
      n4: { wall: '4.62 s', ttft: '3.59 s', agg: '166.3 tok/s', win: true },
      n8: { wall: '9.16 s', ttft: '7.88 s', agg: '167.7 tok/s', win: false },
      n16: { wall: '18.38 s', ttft: '16.65 s', agg: '167.2 tok/s', win: false }
    },
    {
      name: 'p8 (8 Lanes + fast-prefill ON)',
      vram: '1,328 MB free',
      prefill: '2,601 tok/s',
      fail: false,
      n4: { wall: '5.61 s', ttft: '1.05 s', agg: '137.0 tok/s', win: false },
      n8: { wall: '7.08 s', ttft: '2.09 s', agg: '216.8 tok/s', win: true },
      n16: { wall: '13.89 s', ttft: '8.88 s', agg: '221.1 tok/s', win: false }
    },
    {
      name: 'p16 (16 Lanes, fast-pp OFF)',
      vram: '7,334 MB free',
      prefill: '1,551 tok/s',
      fail: false,
      n4: { wall: '6.15 s', ttft: '1.59 s', agg: '124.9 tok/s', win: false },
      n8: { wall: '8.17 s', ttft: '3.18 s', agg: '188.0 tok/s', win: false },
      n16: { wall: '12.17 s', ttft: '6.40 s', agg: '252.5 tok/s', win: false }
    },
    {
      name: 'p16 (16 Lanes + fast-prefill ON)',
      vram: '1,322 MB free',
      prefill: '2,581 tok/s',
      fail: false,
      n4: { wall: '5.62 s', ttft: '1.06 s', agg: '136.7 tok/s', win: false },
      n8: { wall: '7.10 s', ttft: '2.11 s', agg: '216.4 tok/s', win: false },
      n16: { wall: '10.04 s', ttft: '4.27 s', agg: '306.1 tok/s', win: true }
    },
    {
      name: 'p1 (PASTree-16 + fast-pp ON)',
      vram: '290 MB (FAIL!)',
      prefill: '1,950 tok/s',
      fail: true,
      n4: { wall: '4.68 s', ttft: '3.45 s', agg: '164.2 tok/s', win: false },
      n8: { wall: '8.65 s', ttft: '7.29 s', agg: '177.6 tok/s', win: false },
      n16: { wall: '17.19 s', ttft: '15.63 s', agg: '178.7 tok/s', win: false }
    }
  ];

  const crowdVerdicts = {
    4: '<strong>At N = 4 Friends:</strong> Single-slot <strong>p1 (PASTree-16)</strong> wins! Guessing 16 draft tokens keeps the Tensor Cores busier than 4 real friends — finishing in <strong>4.62 s</strong> (166.3 tok/s) with 5,260 MB free!',
    8: '<strong>At N = 8 Friends (Past the Crossover!):</strong> Paged continuous batching overtakes guessing! <strong>p8 + fast-prefill</strong> finishes in <strong>7.08 s</strong> (vs 9.16 s) and slashes p95 first-word wait from <strong>7.88 s → 2.09 s</strong>!',
    16: '<strong>At N = 16 Friends (Full Crowd!):</strong> <strong>p16 + fast-prefill</strong> dominates EVERYTHING — <strong>1.83× faster wall time</strong> (18.38s → 10.04s), <strong>3.9× faster p95 wait</strong> (16.65s → 4.27s), <strong>306.1 tok/s</strong> (T=0.2: 299.7 tok/s), with 1,322 MB free!'
  };

  const nButtons = Array.from(document.querySelectorAll('[data-n]'));
  const lanesGrid = document.getElementById('lanesGrid');
  const crowdVerdict = document.getElementById('crowdVerdict');
  const activeNLine = document.getElementById('activeNLine');

  function renderLanes(nVal) {
    const key = 'n' + nVal;
    const xMap = { 4: 115, 8: 295, 16: 475 };
    if (activeNLine) {
      activeNLine.setAttribute('x1', xMap[nVal]);
      activeNLine.setAttribute('x2', xMap[nVal]);
    }

    nButtons.forEach((b) => {
      const match = Number(b.dataset.n) === nVal;
      b.classList.toggle('active', match);
      b.classList.toggle('success', match);
    });

    crowdVerdict.innerHTML = crowdVerdicts[nVal];

    lanesGrid.innerHTML = laneRows
      .map((r) => {
        const d = r[key];
        const cardClass = r.fail ? 'fail' : d.win ? 'winner' : '';
        const tagText = r.fail
          ? 'UNSAFE (< 512 MB VRAM)'
          : d.win
            ? `WINNER AT N = ${nVal} ★`
            : 'SAFE MODE';
        return `
          <div class="lane-card ${cardClass}">
            <span class="lane-tag">${tagText}</span>
            <h4 style="margin: 2px 0 4px; font-size: 0.92rem;">${r.name}</h4>
            <div style="font-size: 0.76rem; font-weight: 700; color: ${r.fail ? '#9f1239' : 'var(--ink-muted)'};">
              Min Free VRAM: <strong>${r.vram}</strong> • Prefill: ${r.prefill}
            </div>
            <div class="lane-metrics">
              <div class="lane-metric"><small>Total Wall Time</small><b>${d.wall}</b></div>
              <div class="lane-metric"><small>Wait (TTFT p95)</small><b>${d.ttft}</b></div>
              <div class="lane-metric" style="grid-column: span 2;"><small>Combined Team Speed</small><b>${d.agg}</b></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  nButtons.forEach((btn) => {
    btn.addEventListener('click', () => renderLanes(Number(btn.dataset.n)));
  });
  renderLanes(16);

  // --------------------------------------------------------------------------
  // 7. TOY 7: CPU Desk Partitioner (Section 7)
  // --------------------------------------------------------------------------
  const btnDeskClash = document.getElementById('btnDeskClash');
  const btnDeskSplit = document.getElementById('btnDeskSplit');
  const deskGrid = document.getElementById('deskGrid');
  const kpiWait = document.getElementById('kpiWait');
  const kpiDecode = document.getElementById('kpiDecode');
  const kpiPrefill = document.getElementById('kpiPrefill');

  function renderDesks(mode) {
    const split = mode === 'split';
    btnDeskClash.classList.toggle('active', !split);
    btnDeskClash.classList.toggle('danger', !split);
    btnDeskSplit.classList.toggle('active', split);
    btnDeskSplit.classList.toggle('success', split);

    if (!split) {
      deskGrid.innerHTML = Array.from({ length: 8 }, (_, i) => {
        return `<div class="cpu-desk clash">Core ${i}<br><small>A ⚡ B bumping!</small></div>`;
      }).join('');
      kpiWait.textContent = '2,743 ms';
      kpiWait.style.color = '#e11d48';
      kpiDecode.textContent = '145 tok/s';
      kpiDecode.style.color = '#e11d48';
      kpiPrefill.textContent = '1,524 tok/s';
      kpiPrefill.style.color = '#e11d48';
    } else {
      deskGrid.innerHTML = Array.from({ length: 8 }, (_, i) => {
        const isA = i < 4;
        return `<div class="cpu-desk ${isA ? 'worker-a' : 'worker-b'}">Core ${i}<br><small>${isA ? 'Worker A Only' : 'Worker B Only'}</small></div>`;
      }).join('');
      kpiWait.textContent = '1.4 ms (-99.9%!)';
      kpiWait.style.color = '#059669';
      kpiDecode.textContent = '263 tok/s (+81%)';
      kpiDecode.style.color = '#059669';
      kpiPrefill.textContent = '2,930 tok/s (+92%)';
      kpiPrefill.style.color = '#059669';
    }
  }

  btnDeskClash.addEventListener('click', () => renderDesks('clash'));
  btnDeskSplit.addEventListener('click', () => renderDesks('split'));
  renderDesks('clash');
})();
