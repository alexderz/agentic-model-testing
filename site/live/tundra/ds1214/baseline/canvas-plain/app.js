/* ============================================================
   Tundra on a 24 GB RTX 3090 — interaction layer
   Vanilla JS. No dependencies. Every number is taken from SOURCE.md.
   ============================================================ */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = n => Number(n).toLocaleString('en-US');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- bars: animate width when scrolled into view ---------- */
  const barIO = new IntersectionObserver((entries, obs) => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const f = en.target;
      f.style.width = (f.dataset.w || 0) + '%';
      obs.unobserve(f);
    });
  }, { threshold: 0.2 });
  const watchBar = fill => { if (fill) barIO.observe(fill); };

  function makeBar({ label, cls = 'c-green', value = '', meta = '', win = false, fail = false, dim = false, tall = false, target = 0 }) {
    const row = document.createElement('div');
    row.className = 'barrow' + (tall ? ' tall' : '') + (dim ? ' dim' : '') + (fail ? ' is-fail' : '');
    const lab = document.createElement('div');
    lab.className = 'barlabel';
    lab.innerHTML = `<i class="dot ${cls}"></i><span>${label}</span>` +
      (meta ? `<em>${meta}</em>` : '') +
      (win ? '<span class="win">best</span>' : '') +
      (fail ? '<span class="failtag">fails floor</span>' : '');
    const val = document.createElement('div');
    val.className = 'barval';
    val.innerHTML = value;
    const track = document.createElement('div');
    track.className = 'bartrack';
    const fill = document.createElement('div');
    fill.className = `barfill ${cls}`;
    fill.style.width = '0%';
    fill.dataset.w = String(target);
    track.appendChild(fill);
    row.append(lab, val, track);
    return { row, fill, val, lab };
  }

  /* ---------- scroll progress ---------- */
  const progressBar = $('#progressBar');
  function onScroll() {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    progressBar.style.width = max > 0 ? clamp((h.scrollTop / max) * 100, 0, 100) + '%' : '0%';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ---------- rail active state ---------- */
  (function initRail() {
    const links = $$('#railNav a');
    if (!('IntersectionObserver' in window) || !links.length) return;
    const byId = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        links.forEach(a => a.classList.remove('active'));
        const a = byId.get(en.target.id);
        if (a) a.classList.add('active');
      });
    }, { rootMargin: '-35% 0px -60% 0px', threshold: 0 });
    byId.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  })();

  /* ---------- reveal on scroll + hero count-up ---------- */
  function countUp(el) {
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = fmt(target); return; }
    const dur = 1100;
    const start = performance.now();
    function tick(t) {
      const p = clamp((t - start) / dur, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  (function initReveal() {
    const sections = $$('[data-reveal]');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      sections.forEach(s => s.classList.add('in'));
    } else {
      const io = new IntersectionObserver((entries, obs) => {
        entries.forEach(en => {
          if (!en.isIntersecting) return;
          en.target.classList.add('in');
          obs.unobserve(en.target);
        });
      }, { threshold: 0.05, rootMargin: '0px 0px -6% 0px' });
      sections.forEach(s => io.observe(s));
    }
    // hero stats
    setTimeout(() => $$('.hero [data-count]').forEach(countUp), 180);
  })();

  /* ============================================================
     Figure 1 — traditional GGUF vs FROST pipeline
     ============================================================ */
  (function initMismatch() {
    const PATHS = {
      frost: {
        read: ['Packed FROST block in GDDR6X', 'A routed-expert block of 128 weights arrives as 60 or 74 bytes.'],
        decode: ['Codebook decode in shared memory', 'Kernels decode the compact codebook tables in fast on-chip shared memory — weights are never inflated into FP16 registers.'],
        math: ['K32 INT8 Tensor Core', 'Decoded values feed Ampere\u2019s native INT8 K32 matrix instructions directly.'],
        verdict: 'Within budget',
        caption: 'Compiled sm_86 kernels stay at or below 64 registers per thread with zero local-memory spills, preserving full warp residency on the Streaming Multiprocessor.',
        extra: 0
      },
      gguf: {
        read: ['Packed GGUF block in GDDR6X', '3-bit / 4-bit blocks designed to shrink files on disk and over the bus — not to feed INT8 Tensor Cores.'],
        decode: ['Unpack \u2192 dequantize to FP16 in registers', 'Every weight is unpacked and cast to FP16 inside registers on each inner-loop tile, then processed with FP16 matrix math.'],
        math: ['FP16 matrix math', 'Ampere\u2019s higher-throughput native INT8 pipeline sits idle for the bulk of the model\u2019s weights.'],
        verdict: 'Spill risk',
        caption: 'Extra registers and arithmetic on every tile push past the 64-register ceiling — risking occupancy loss or spills to slow local memory. Intermediate FP16 footprints also limit reuse across prompt rows.',
        extra: 24
      }
    };
    const pipe = $('#pipe');
    const gauge = $('.gauge');
    function setPath(mode) {
      const d = PATHS[mode];
      $$('#pathTabs .tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.path === mode)));
      pipe.dataset.path = mode;
      $('#nodeReadTitle').textContent = d.read[0];
      $('#nodeReadText').textContent = d.read[1];
      $('#nodeDecodeTitle').textContent = d.decode[0];
      $('#nodeDecodeText').textContent = d.decode[1];
      $('#nodeMathTitle').textContent = d.math[0];
      $('#nodeMathText').textContent = d.math[1];
      gauge.classList.toggle('over', mode === 'gguf');
      $('#gaugeFill').style.width = '66.666%';
      $('#gaugeExtra').style.width = d.extra + '%';
      const v = $('#gaugeVerdict');
      v.textContent = d.verdict;
      v.classList.toggle('bad', mode === 'gguf');
      $('#gaugeCaption').textContent = d.caption;
    }
    $$('#pathTabs .tab').forEach(t => t.addEventListener('click', () => setPath(t.dataset.path)));
    setPath('frost');
  })();

  /* ============================================================
     Figure 2 — 10,240-expert dot grid
     ============================================================ */
  (function initExperts() {
    const canvas = $('#expertGrid');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const COLS = 256, ROWS = 40, TOTAL = COLS * ROWS;
    let cw = 0, ch = 0;
    let active = new Set();
    let timer = null, clearTimer = null, started = false, visible = false;

    function clearActive() {
      active = new Set();
      $('#expertCount').textContent = 'active: 0 / ' + fmt(TOTAL);
      draw();
    }
    function draw() {
      if (!cw || !ch) return;
      ctx.clearRect(0, 0, cw, ch);
      const padX = 6, padY = 6;
      const cellW = (cw - padX * 2) / COLS;
      const cellH = (ch - padY * 2) / ROWS;
      const dw = Math.max(1.2, cellW - Math.max(0.35, cellW * 0.24));
      const dh = Math.max(1.2, cellH - Math.max(0.35, cellH * 0.24));
      // inactive field, one colour
      ctx.fillStyle = '#2b3d58';
      for (let r = 0; r < ROWS; r++) {
        const y = padY + r * cellH;
        for (let c = 0; c < COLS; c++) ctx.fillRect(padX + c * cellW, y, dw, dh);
      }
      // active few, with glow
      ctx.save();
      ctx.fillStyle = '#c9ff86';
      ctx.shadowColor = 'rgba(143, 212, 74, 0.95)';
      ctx.shadowBlur = 10;
      active.forEach(i => {
        const r = Math.floor(i / COLS), c = i % COLS;
        ctx.fillRect(padX + c * cellW - 0.4, padY + r * cellH - 0.4, dw + 0.8, dh + 0.8);
      });
      ctx.restore();
    }
    function fire() {
      active = new Set();
      const layers = new Set();
      while (layers.size < 5) layers.add(Math.floor(Math.random() * ROWS));
      layers.forEach(row => {
        const k = 1 + Math.floor(Math.random() * 2);
        for (let i = 0; i < k; i++) active.add(row * COLS + Math.floor(Math.random() * COLS));
      });
      $('#expertCount').textContent = 'active: ' + active.size + ' / ' + fmt(TOTAL) + ' (illustrative)';
      draw();
      clearTimeout(clearTimer);
      clearTimer = setTimeout(clearActive, 1500);
    }
    function start() {
      if (started) return;
      started = true;
      fire();
      if (!reduceMotion) timer = setInterval(() => { if (visible) fire(); }, 2600);
    }
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cw = Math.max(1, Math.round(r.width));
      ch = Math.max(1, Math.round(r.height));
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    window.addEventListener('resize', resize);
    resize();

    $('#expertBtn').addEventListener('click', () => { start(); fire(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries, obs) => {
        entries.forEach(en => {
          visible = en.isIntersecting;
          if (en.isIntersecting) { start(); obs.unobserve(en.target); }
        });
      }, { threshold: 0.25 }).observe(canvas);
    } else {
      visible = true;
      start();
    }
    // stop interval when tab hidden is unnecessary; interval checks visibility
  })();

  /* ============================================================
     Figure 3 — FROST block anatomy explorer
     ============================================================ */
  (function initBlock() {
    const SCALE = {
      id: 'scale', label: 'Scale', short: '2 B', bytes: 2, color: 'var(--amber)',
      title: 'Block scale — 2 bytes',
      text: 'A single FP16 half-precision scale covers all 128 weights. Its sign bit doubles as a 1-bit selector between two learned codebook banks stored in the GGUF metadata under <code>tundra.frost.*</code>.'
    };
    const BLOCK = {
      frost3: {
        total: 60, bpw: '3.75 bits per weight',
        fields: [
          SCALE,
          { id: 'group', label: 'Group indices', short: '10 B', bytes: 10, color: 'var(--cyan)',
            title: 'Group table index — 10 bytes',
            text: '16 groups × 5-bit codebook table index (16 × 5 / 8 = 10 bytes). Each group of 8 weights names one of 32 learned 8-weight entries inside the selected bank.' },
          { id: 'weights', label: 'Weight lookups', short: '48 B', bytes: 48, color: 'var(--violet)',
            title: 'Weight lookup indices — 48 bytes',
            text: '128 weights × 3-bit codebook lookup index (128 × 3 / 8 = 48 bytes). Each 3-bit index selects one of 8 values from its group\u2019s codebook entry.' }
        ]
      },
      frost4: {
        total: 74, bpw: '4.625 bits per weight',
        fields: [
          SCALE,
          { id: 'group', label: 'Group indices', short: '8 B', bytes: 8, color: 'var(--cyan)',
            title: 'Group table index — 8 bytes',
            text: '16 groups × 4-bit codebook table index (16 × 4 / 8 = 8 bytes). Each group of 8 weights names one of 16 learned entries inside the selected bank.' },
          { id: 'weights', label: 'Signed 4-bit values', short: '64 B', bytes: 64, color: 'var(--violet)',
            title: 'Signed 4-bit values — 64 bytes',
            text: '128 weights × signed 4-bit values (128 × 4 / 8 = 64 bytes). Stored directly as signed 4-bit numbers rather than as lookup indices.' }
        ]
      }
    };

    const grid = $('#wgrid'), strip = $('#bstrip'), legend = $('#blegend'), detail = $('#bdetail');
    let type = 'frost3', selected = 'scale';
    const cells = [];

    for (let g = 0; g < 16; g++) {
      for (let w = 0; w < 8; w++) {
        const c = document.createElement('div');
        c.className = 'wcell';
        c.dataset.group = String(g);
        c.title = `Group ${g} · weight ${w + 1}`;
        grid.appendChild(c);
        cells.push(c);
      }
    }

    function clearHot() { cells.forEach(c => c.classList.remove('hot')); }

    function render() {
      const B = BLOCK[type];
      $('#blockTotal').textContent = B.total + ' B';
      $('#blockBpw').textContent = B.bpw;

      strip.innerHTML = '';
      legend.innerHTML = '';
      B.fields.forEach(f => {
        const seg = document.createElement('button');
        seg.type = 'button';
        seg.className = 'bseg' + (selected === f.id ? ' on' : '');
        seg.style.setProperty('--c', f.color);
        seg.style.flex = `${f.bytes} 1 0`;
        seg.dataset.field = f.id;
        seg.setAttribute('aria-label', `${f.label} — ${f.short}`);
        seg.title = `${f.label} — ${f.short}`;
        strip.appendChild(seg);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bl-btn' + (selected === f.id ? ' on' : '');
        btn.dataset.field = f.id;
        btn.innerHTML = `<i style="--c:${f.color}"></i><span>${f.label}<small>${f.short}</small></span>`;
        legend.appendChild(btn);
      });

      const f = B.fields.find(x => x.id === selected) || B.fields[0];
      detail.innerHTML = `<h4>${f.title}</h4><p>${f.text}</p>`;
    }

    let decodeTimer = null;
    function decode() {
      // light the 16 groups one after another, then settle back to base colour
      clearHot();
      clearTimeout(decodeTimer);
      cells.forEach(c => c.classList.remove('decoded'));
      cells.forEach((c, i) => {
        const g = Math.floor(i / 8);
        c.style.transitionDelay = `${g * 60 + (i % 8) * 10}ms`;
      });
      void grid.offsetWidth;
      cells.forEach(c => c.classList.add('decoded'));
      decodeTimer = setTimeout(() => {
        cells.forEach(c => { c.classList.remove('decoded'); c.style.transitionDelay = ''; });
      }, 1900);
    }

    strip.addEventListener('click', e => {
      const b = e.target.closest('.bseg');
      if (!b) return;
      selected = b.dataset.field;
      clearHot();
      render();
    });
    legend.addEventListener('click', e => {
      const b = e.target.closest('.bl-btn');
      if (!b) return;
      selected = b.dataset.field;
      clearHot();
      render();
    });
    grid.addEventListener('click', e => {
      const c = e.target.closest('.wcell');
      if (!c) return;
      const g = Number(c.dataset.group);
      selected = 'group';
      render();
      cells.forEach(x => x.classList.toggle('hot', Number(x.dataset.group) === g));
      const f = BLOCK[type].fields.find(x => x.id === 'group');
      detail.innerHTML = `<h4>Group ${g} — ${f.title}</h4><p>${f.text}</p>`;
    });
    $$('#blockTabs .tab').forEach(t => t.addEventListener('click', () => {
      type = t.dataset.type;
      $$('#blockTabs .tab').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      clearHot();
      render();
    }));
    $('#decodeBtn').addEventListener('click', decode);
    render();
  })();

  /* ============================================================
     Figure 5 — fidelity charts
     ============================================================ */
  (function initFidelity() {
    const FID = [
      { id: 'frost4', name: 'FROST4', cls: 'c-violet', shard: '20.46 GB', flips: { main: 94, holdout: 17 }, p90: { main: 9, holdout: 0 }, cvar: { main: 0.4259, holdout: 0.3968 } },
      { id: 'ud', name: 'UD-IQ4_XS', cls: 'c-gray', shard: '19.11 GB', flips: { main: 125, holdout: 22 }, p90: { main: 12, holdout: 2 }, cvar: { main: 0.4761, holdout: 0.4455 } },
      { id: 'frost35', name: 'FROST3.5', cls: 'c-green', shard: '18.28 GB', flips: { main: 162, holdout: 31 }, p90: { main: 11, holdout: 3 }, cvar: { main: 0.4973, holdout: 0.4878 } },
      { id: 'frost3', name: 'FROST3', cls: 'c-cyan', shard: '17.18 GB', flips: { main: 194, holdout: 39 }, p90: { main: 17, holdout: 4 }, cvar: { main: 0.5535, holdout: 0.5127 } },
      { id: 'iq3s', name: 'IQ3_S', cls: 'c-gray', shard: null, flips: { main: 248, holdout: null }, p90: { main: null, holdout: null }, cvar: { main: null, holdout: null } },
      { id: 'iq3xxs', name: 'IQ3_XXS', cls: 'c-gray', shard: null, flips: { main: 305, holdout: null }, p90: { main: null, holdout: null }, cvar: { main: null, holdout: null } }
    ];
    const flipRows = $('#flipRows'), cvarRows = $('#cvarRows');
    const refs = { flip: {}, cvar: {} };
    const CVAR_MAX = 0.6;

    FID.forEach(d => {
      // flips row
      const fr = document.createElement('div');
      fr.className = 'barrow tall';
      fr.innerHTML = `<div class="barlabel"><i class="dot ${d.cls}"></i><span>${d.name}</span>` +
        `<em>${d.shard ? d.shard + ' shard' : 'conventional 3-bit'}</em>` +
        `<em class="p90"></em></div>` +
        `<div class="barval">—</div>` +
        `<div class="bartrack"><div class="barfill ${d.cls}" style="width:0%"></div></div>`;
      flipRows.appendChild(fr);
      refs.flip[d.id] = { row: fr, fill: fr.querySelector('.barfill'), val: fr.querySelector('.barval'), p90: fr.querySelector('.p90') };

      // cvar row
      const cr = document.createElement('div');
      cr.className = 'barrow tall';
      cr.innerHTML = `<div class="barlabel"><i class="dot ${d.cls}"></i><span>${d.name}</span>` +
        `<em>${d.shard ? d.shard + ' shard' : 'conventional 3-bit'}</em></div>` +
        `<div class="barval">—</div>` +
        `<div class="bartrack"><div class="barfill ${d.cls}" style="width:0%"></div></div>`;
      cvarRows.appendChild(cr);
      refs.cvar[d.id] = { row: cr, fill: cr.querySelector('.barfill'), val: cr.querySelector('.barval') };
    });

    function update(scope) {
      const maxFlip = Math.max(...FID.map(d => d.flips[scope] ?? 0));
      FID.forEach(d => {
        const f = d.flips[scope], p = d.p90[scope], c = d.cvar[scope];
        const fr = refs.flip[d.id];
        fr.val.textContent = f == null ? '—' : fmt(f);
        fr.p90.textContent = f == null ? '' : `· ${p} at p ≥ 0.90`;
        fr.fill.style.width = f == null ? '0%' : (f / maxFlip * 100).toFixed(2) + '%';
        fr.row.classList.toggle('dim', f == null);

        const cr = refs.cvar[d.id];
        cr.val.textContent = c == null ? '—' : c.toFixed(4);
        cr.fill.style.width = c == null ? '0%' : (c / CVAR_MAX * 100).toFixed(2) + '%';
        cr.row.classList.toggle('dim', c == null);
      });
      const split = scope === 'main' ? 'Main · 24,249 positions' : 'Holdout · 7,738 positions';
      $('#meanTvNote').innerHTML = `<b>Mean Total Variation — not plotted above · ${split}</b><br>FROST4 0.03309 / 0.03101 · UD-IQ4_XS 0.03637 / 0.03342 <span style="opacity:.7">(main / holdout)</span> — not reported for the narrower profiles.`;
    }

    $$('#scopeTabs .tab').forEach(t => t.addEventListener('click', () => {
      $$('#scopeTabs .tab').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      update(t.dataset.scope);
    }));
    // first paint at width 0, then animate in
    update('main');
    requestAnimationFrame(() => requestAnimationFrame(() => update('main')));
  })();

  /* ============================================================
     Figure 6 — 24 GB VRAM budget
     ============================================================ */
  (function initVram() {
    const VRAM = {
      frost3: {
        name: 'FROST3 · 17.18 GB shard',
        sub: '262,144-token quantized KV cache, everything on GPU',
        peak: 22377, pass: true, verdict: 'PASS',
        caption: 'Peak 22,377 MB · ~1,745 MB free headroom',
        notes: [
          'The report also places 229,376 tokens in FP16 KV at 24,169 MB peak.',
          '10,240 experts, <code>Q8_0</code> dense layers, active <code>INT8</code> KV, the DFlash-2 drafter and CUDA graph buffers all live in GDDR6X.'
        ]
      },
      frost35: {
        name: 'FROST3.5 · 18.28 GB shard',
        sub: 'Full 262,144-token quantized KV entirely on GPU',
        peak: 23553, pass: true, tight: true, verdict: 'PASS · tight',
        caption: 'Peak 23,553 MB · ~569 MB free at 261,888 tokens',
        notes: [
          'After reading 261,888 tokens it still generates at <strong>189.6 tok/s</strong>; 224–238 tok/s on shorter prompts.',
          '~1,052 MB free and 19.6 GB host RAM during 21K-token workloads.'
        ]
      },
      frost4all: {
        name: 'FROST4 · 20.46 GB shard · all-VRAM placement',
        sub: '131,072-token quantized KV, everything on GPU',
        peak: 24285, pass: false, verdict: 'FAIL · below floor',
        caption: 'Measured peak 24,285 MB · only ~304 MB free — below the 512 MB safety floor',
        notes: [
          'Packing FROST4 + a 131,072-token KV entirely in VRAM fails the operational floor. The measured 24,285 MB peak sits past the nominal 24,122 MB usable ceiling; the report\u2019s ~304 MB free reading is still under 512 MB.',
          'Evicting experts to RAM to make room would crush decode speed on every token.'
        ]
      },
      frost4stream: {
        name: 'FROST4 · 20.46 GB shard · host-RAM-streamed KV',
        sub: 'Full 262,144-token KV with <code>--kv-resident 65536</code> + <code>--vram-reserve-mib 512</code>',
        peak: 24122 - 756, pass: true, verdict: 'PASS · streamed KV',
        caption: '~756 MB free at --kv-resident 65536 · 23.3 GB host RAM · peak ≈ 23,366 MB',
        notes: [
          'All 10,240 experts stay pinned on the GPU; only older KV pages stream between a ~990 MB hot VRAM window and <strong>2.58 GB</strong> of <code>cudaHostAlloc</code> pinned host RAM.',
          'Still decodes at <strong>195.6–226.8 tok/s</strong> with 5,012–5,676 tok/s prefill.',
          'During giant prefills, expert-cache VRAM can be borrowed for scratch and all 10,240 experts restored before decode begins.'
        ]
      }
    };
    const fill = $('#memfill'), free = $('#memfree'), track = $('#memtrack');

    function setCfg(key) {
      const v = VRAM[key];
      $$('#vramTabs .tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.cfg === key)));
      $('#vramName').textContent = v.name;
      $('#vramSub').innerHTML = v.sub;
      const pct = clamp(v.peak / 24122 * 100, 0, 100);
      track.classList.toggle('fail', !v.pass);
      fill.style.width = pct.toFixed(2) + '%';
      free.style.left = pct.toFixed(2) + '%';
      const pill = $('#vramVerdict');
      pill.textContent = v.verdict;
      pill.className = 'pill' + (v.pass ? '' : ' bad');
      $('#vramCaption').textContent = v.caption;
      $('#vramNotes').classList.toggle('fail', !v.pass);
      $('#vramNotes').innerHTML = v.notes.map(n => `<li>${n}</li>`).join('');
    }
    $$('#vramTabs .tab').forEach(t => t.addEventListener('click', () => setCfg(t.dataset.cfg)));
    setCfg('frost3');
  })();

  /* ============================================================
     Figure 7 — archive TTFT bars (static HTML data-w)
     ============================================================ */
  $$('#figArchive .barfill[data-w]').forEach(watchBar);

  /* ============================================================
     Figure 8 — DFlash-2 demo + decode charts
     ============================================================ */
  (function initSpec() {
    const slotsEl = $('#specSlots');
    const N = 8;
    for (let i = 0; i < N; i++) {
      const s = document.createElement('div');
      s.className = 'slot';
      s.textContent = String(i + 1);
      slotsEl.appendChild(s);
    }
    const slots = Array.from(slotsEl.children);
    let mode = 'plain', gen = 0;

    // charts
    function specChart(container, items) {
      const max = 260;
      items.forEach(it => {
        const bar = makeBar({ label: it[0], cls: it[2], value: `${it[1].toFixed(1)} <small>tok/s</small>`, target: it[1] / max * 100, tall: true });
        container.appendChild(bar.row);
        watchBar(bar.fill);
      });
    }
    specChart($('#spec35Rows'), [
      ['Plain decode', 176.6, 'c-gray'],
      ['+ DFlash-2 · T = 0', 238.2, 'c-green'],
      ['+ DFlash-2 · T = 0.8', 230.4, 'c-cyan']
    ]);
    specChart($('#spec4Rows'), [
      ['Plain decode', 172.3, 'c-gray'],
      ['+ DFlash-2 · T = 0', 186.6, 'c-violet'],
      ['+ DFlash-2 · T = 0.8', 207.5, 'c-violet']
    ]);

    function reset() {
      slots.forEach(s => { s.className = 'slot'; s.textContent = ''; });
    }
    function explain() {
      $('#specExplain').textContent = mode === 'plain'
        ? 'Plain decode: each token needs its own forward pass. Eight tokens mean eight reads of the ~3B active weights out of GDDR6X — the Tensor Cores wait on memory most of the time.'
        : 'DFlash-2: the ~212 MB drafter predicts a block of tokens; the 35B target verifies them together in one batched pass, reading the active weights once. Any rejected draft is discarded and the target\u2019s own token stands — greedy output is bit-for-bit identical. (Illustrative: 4 accepted per pass.)';
    }
    function run() {
      const my = ++gen;
      reset();
      clearTimeout(run._t);
      if (mode === 'plain') {
        $('#specPasses').textContent = '8';
        $('#specReads').textContent = '8';
        let i = 0;
        (function step() {
          if (my !== gen) return;
          if (i >= N) return;
          slots[i].classList.add('filled');
          slots[i].textContent = 'tok';
          i++;
          if (i < N) run._t = setTimeout(step, reduceMotion ? 0 : 380);
        })();
      } else {
        $('#specPasses').textContent = '2';
        $('#specReads').textContent = '2';
        let pass = 0;
        (function step() {
          if (my !== gen) return;
          const base = pass * 4;
          for (let k = 0; k < 4; k++) { slots[base + k].classList.add('drafted'); slots[base + k].textContent = 'draft'; }
          setTimeout(() => {
            if (my !== gen) return;
            for (let k = 0; k < 4; k++) {
              slots[base + k].className = 'slot accepted';
              slots[base + k].textContent = 'tok';
            }
            pass++;
            if (pass < 2) setTimeout(step, reduceMotion ? 0 : 420);
          }, reduceMotion ? 0 : 680);
        })();
      }
    }
    $$('#specTabs .tab').forEach(t => t.addEventListener('click', () => {
      mode = t.dataset.mode;
      $$('#specTabs .tab').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      explain();
      run();
    }));
    $('#specRun').addEventListener('click', run);
    explain();
    reset();
    // auto-run once when visible
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries, obs) => {
        entries.forEach(en => {
          if (en.isIntersecting) { run(); obs.unobserve(en.target); }
        });
      }, { threshold: 0.35 }).observe($('#figSpec'));
    } else {
      run();
    }
  })();

  /* ============================================================
     Figure 9 — PASTree-16
     ============================================================ */
  (function initTree() {
    const svg = $('#treeSvg');
    if (!svg) return;
    const NS = 'http://www.w3.org/2000/svg';
    const pos = [
      [280, 30],
      [118, 88], [280, 88], [442, 88],
      [56, 146], [168, 146], [280, 146], [392, 146], [504, 146],
      [28, 208], [104, 208], [180, 208], [256, 208], [332, 208], [408, 208], [484, 208]
    ];
    const edges = [
      [0, 1], [0, 2], [0, 3],
      [1, 4], [1, 5],
      [2, 5], [2, 6], [2, 7],
      [3, 7], [3, 8],
      [4, 9], [4, 10],
      [5, 10], [5, 11],
      [6, 11], [6, 12], [6, 13],
      [7, 13], [7, 14],
      [8, 14], [8, 15]
    ];
    const acceptedNodes = new Set([0, 3, 7, 14]);
    const edgeEls = {}, nodeEls = {};

    edges.forEach(([a, b], i) => {
      const ln = document.createElementNS(NS, 'line');
      ln.setAttribute('x1', pos[a][0]); ln.setAttribute('y1', pos[a][1]);
      ln.setAttribute('x2', pos[b][0]); ln.setAttribute('y2', pos[b][1]);
      ln.setAttribute('class', 'edge');
      svg.appendChild(ln);
      edgeEls[`${a}-${b}`] = ln;
    });
    pos.forEach((p, i) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 9);
      c.setAttribute('class', 'tnode');
      svg.appendChild(c);
      nodeEls[i] = c;
    });

    function clearTree() {
      Object.values(edgeEls).forEach(e => e.classList.remove('on'));
      Object.values(nodeEls).forEach(n => n.classList.remove('on'));
    }
    function play() {
      clearTree();
      const pathNodes = [0, 3, 7, 14];
      const pathEdges = ['0-3', '3-7', '7-14'];
      const step = reduceMotion ? 0 : 280;
      pathNodes.forEach((n, i) => setTimeout(() => nodeEls[n].classList.add('on'), i * step));
      pathEdges.forEach((e, i) => setTimeout(() => edgeEls[e].classList.add('on'), i * step + step * 0.6));
      setTimeout(() => { if (!reduceMotion) play._done = true; }, 4 * step);
    }
    $('#treeBtn').addEventListener('click', play);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries, obs) => {
        entries.forEach(en => {
          if (en.isIntersecting) { play(); obs.unobserve(en.target); }
        });
      }, { threshold: 0.35 }).observe(svg);
    } else {
      play();
    }
  })();

  /* ============================================================
     Figure 10 — sampling trap
     ============================================================ */
  (function initSampling() {
    const inK = $('#inTopk'), inP = $('#inTopp'), inM = $('#inMinp');
    const outK = $('#outTopk'), outP = $('#outTopp'), outM = $('#outMinp');
    const rowsEl = $('#sampRows');
    const SCALE = 170;

    const graphRow = makeBar({
      label: 'Graph mode · fused GPU Gumbel-max', cls: 'c-green',
      value: '157–167 <small>tok/s</small>', meta: 'PASTree-16 100% active',
      target: 162 / SCALE * 100, tall: true
    });
    const serialRow = makeBar({
      label: 'Serial fallback · tau = 1, no drafting', cls: 'c-red',
      value: '~41 <small>tok/s</small>', meta: 'PASTree-16 disabled',
      target: 41 / SCALE * 100, tall: true
    });
    rowsEl.append(graphRow.row, serialRow.row);
    watchBar(graphRow.fill);
    watchBar(serialRow.fill);

    const PRESETS = {
      greedy: { k: 0, p: 1, m: 0 },
      pure: { k: 0, p: 1, m: 0 },
      filtered: { k: 0, p: 0.95, m: 0 }
    };

    function update() {
      const k = Number(inK.value), p = Number(inP.value), m = Number(inM.value);
      outK.textContent = String(k);
      outP.textContent = p.toFixed(2);
      outM.textContent = m.toFixed(2);
      const filtered = k > 0 || p < 1 || m > 0;
      const status = $('#sampStatus');
      status.dataset.state = filtered ? 'serial' : 'graph';
      if (filtered) {
        $('#sampBadge').textContent = 'Serial mode · ~4× speed cliff';
        $('#sampDesc').textContent = 'Truncation and renormalization across the 16-branch tree breaks the fast GPU Gumbel-max path. The request silently drops into serial mode: tau = 1, no drafting, ~41 tok/s.';
        graphRow.row.classList.add('dim');
        serialRow.row.classList.remove('dim');
      } else {
        $('#sampBadge').textContent = 'Graph mode · PASTree-16 active';
        $('#sampDesc').textContent = 'Fused GPU Gumbel-max sampler runs directly inside the captured CUDA graph. Greedy (T = 0) and pure-temperature sampling both stay on the fast path.';
        graphRow.row.classList.remove('dim');
        serialRow.row.classList.add('dim');
      }
      return filtered;
    }

    function applyPreset(name) {
      const p = PRESETS[name];
      inK.value = p.k; inP.value = p.p; inM.value = p.m;
      $$('#sampPresets .tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.preset === name)));
      update();
    }
    $$('#sampPresets .tab').forEach(t => t.addEventListener('click', () => applyPreset(t.dataset.preset)));
    [inK, inP, inM].forEach(inp => inp.addEventListener('input', () => {
      $$('#sampPresets .tab').forEach(t => t.setAttribute('aria-selected', 'false'));
      update();
    }));
    applyPreset('greedy');
  })();

  /* ============================================================
     Figure 11 — concurrency crossover
     ============================================================ */
  (function initConc() {
    const CONC = [
      { id: 'p1', name: 'p1', meta: 'PASTree-16 · fast-prefill OFF · 5,260 MB free', cls: 'c-cyan',
        n: { 4: [4.62, 3.59, 166.3], 8: [9.16, 7.88, 167.7], 16: [18.38, 16.65, 167.2] }, prefill: 1381 },
      { id: 'p8', name: 'p8', meta: 'paged batching · fast-prefill ON · 1,328 MB free', cls: 'c-amber',
        n: { 4: [5.61, 1.05, 137.0], 8: [7.08, 2.09, 216.8], 16: [13.89, 8.88, 221.1] }, prefill: 2601 },
      { id: 'p16', name: 'p16', meta: 'paged batching · fast-prefill OFF · 7,334 MB free', cls: 'c-violet',
        n: { 4: [6.15, 1.59, 124.9], 8: [8.17, 3.18, 188.0], 16: [12.17, 6.40, 252.5] }, prefill: 1551 },
      { id: 'p16fp', name: 'p16', meta: 'paged batching · fast-prefill ON · 1,322 MB free', cls: 'c-green',
        n: { 4: [5.62, 1.06, 136.7], 8: [7.10, 2.11, 216.4], 16: [10.04, 4.27, 306.1] }, prefill: 2581 },
      { id: 'p1fp', name: 'p1', meta: 'PASTree-16 · fast-prefill ON · only 290 MB free', cls: 'c-red', fail: true,
        n: { 4: [4.68, 3.45, 164.2], 8: [8.65, 7.29, 177.6], 16: [17.19, 15.63, 178.7] }, prefill: 1950 }
    ];
    const WALL = $('#concWall'), TTFT = $('#concTtft'), AGG = $('#concAgg'), PREF = $('#concPref');

    const NOTES = {
      4: '<strong>N = 4:</strong> single-slot PASTree-16 finishes first — 4.62 s vs 5.62 s — because speculative verification feeds 16 draft tokens per step while 4 real users only form a batch of 4. <em>p1 + fast-prefill</em> is marginally faster in wall time (4.68 s) but leaves 290 MB free: it fails the 512 MB floor and is not usable.',
      8: '<strong>N = 8:</strong> paged batching overtakes tree speculation — 7.08 s vs 9.16 s wall, and TTFT p95 drops from 7.88 s to 2.09 s. p8 and p16 + fast-prefill are within 0.02 s of each other here; the crossover between tree and paged sits just below this point.',
      16: '<strong>N = 16:</strong> <code>p16 --fast-prefill</code> dominates every axis — wall 18.38 → 10.04 s (1.83×), TTFT p95 16.65 → 4.27 s (3.9×), aggregate decode 167.2 → 306.1 tok/s (1.83×), delta prefill 1,551 → 2,581 tok/s (1.66×) — all while keeping 1,322 MB free. At pure-temp T = 0.2: p1 takes 19.25 s; p16 + fast-prefill 10.25 s at 299.7 tok/s.'
    };

    function fillChart(container, getter, max, fmtFn, best) {
      container.innerHTML = '';
      CONC.forEach(m => {
        const v = getter(m);
        const isBest = !m.fail && v === best;
        const bar = makeBar({
          label: m.name, cls: m.cls, value: fmtFn(v), meta: m.meta,
          win: isBest, fail: !!m.fail, target: v / max * 100, tall: true
        });
        container.appendChild(bar.row);
      });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        $$('.barfill', container).forEach(f => { f.style.width = (f.dataset.w || 0) + '%'; });
      }));
    }

    function render(nStr) {
      const n = Number(nStr);
      const ok = CONC.filter(m => !m.fail);
      const bestWall = Math.min(...ok.map(m => m.n[n][0]));
      const bestTtft = Math.min(...ok.map(m => m.n[n][1]));
      const bestAgg = Math.max(...ok.map(m => m.n[n][2]));
      fillChart(WALL, m => m.n[n][0], Math.max(...CONC.map(m => m.n[n][0])), v => v.toFixed(2) + ' <small>s</small>', bestWall);
      fillChart(TTFT, m => m.n[n][1], Math.max(...CONC.map(m => m.n[n][1])), v => v.toFixed(2) + ' <small>s</small>', bestTtft);
      fillChart(AGG, m => m.n[n][2], Math.max(...CONC.map(m => m.n[n][2])), v => v.toFixed(1) + ' <small>tok/s</small>', bestAgg);
      fillChart(PREF, m => m.prefill, Math.max(...CONC.map(m => m.prefill)), v => fmt(v) + ' <small>tok/s</small>', Math.max(...ok.map(m => m.prefill)));
      $('#concNotes').innerHTML = `<p>${NOTES[n]}</p>`;
    }

    $$('#concTabs .tab').forEach(t => t.addEventListener('click', () => {
      $$('#concTabs .tab').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      render(t.dataset.n);
    }));
    render('8');
  })();

  /* ============================================================
     Figure 12 — fast-prefill workspace (free VRAM)
     ============================================================ */
  (function initWs() {
    const root = $('#wsRows');
    if (!root) return;
    const MAX = 7334;
    const items = [
      { label: 'p16 · fast-prefill OFF', cls: 'c-green', value: '7,334 <small>MB free</small>', meta: 'nothing extra allocated', target: 100 },
      { label: 'p16 · fast-prefill ON', cls: 'c-amber', value: '1,322 <small>MB free</small>', meta: '~6.0 GB runtime workspace', target: 1322 / MAX * 100 },
      { label: 'p1 · PASTree-16, fast-prefill ON', cls: 'c-red', value: '290 <small>MB free</small>', meta: 'DFlash-2 + PASTree-16 buffers still loaded', fail: true, target: 290 / MAX * 100 }
    ];
    items.forEach(it => {
      const bar = makeBar({ ...it, tall: true });
      root.appendChild(bar.row);
      watchBar(bar.fill);
    });
  })();

  /* ============================================================
     Figure 13 — CPU core partitioning
     ============================================================ */
  (function initHost() {
    const root = $('#hostRows');
    if (!root) return;
    const data = [
      { title: 'Decode throughput', unit: 'tok/s', before: 145, after: 263, delta: '+81%' },
      { title: 'Prefill throughput', unit: 'tok/s', before: 1524, after: 2930, delta: '+92%' },
      { title: 'Host scheduling wait per request', unit: 'ms', before: 2743, after: 1.4, delta: '2,743 → 1.4 ms' }
    ];
    data.forEach(d => {
      const wrap = document.createElement('div');
      wrap.className = 'hm';
      wrap.innerHTML = `<div class="hm-head"><b>${d.title}</b><span>${d.unit}</span><span class="hm-delta">${d.delta}</span></div>`;
      const scale = Math.max(d.before, d.after);
      [['Shared cores', d.before, 'c-gray'], ['Partitioned cores', d.after, 'c-green']].forEach(([lbl, v, cls]) => {
        const row = document.createElement('div');
        row.className = 'hm-row';
        const unit = d.unit === 'ms' ? ' ms' : ' tok/s';
        row.innerHTML = `<span>${lbl}</span><div class="bartrack"><div class="barfill ${cls}" style="min-width:2px" data-w="${(v / scale * 100).toFixed(2)}"></div></div><b>${fmt(v)}${unit}</b>`;
        wrap.appendChild(row);
        watchBar(row.querySelector('.barfill'));
      });
      root.appendChild(wrap);
    });
  })();

})();
