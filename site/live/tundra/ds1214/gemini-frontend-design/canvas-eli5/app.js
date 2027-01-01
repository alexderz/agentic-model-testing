(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const fmt = n => Number(n).toLocaleString('en-US');
  const checked = name => document.querySelector('input[name="' + name + '"]:checked').value;

  /* ---------- Sticky header state ---------- */
  const header = $('#siteHeader');
  const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Scroll reveal (progressive: content is visible without JS) ---------- */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const targets = $$('[data-reveal]');
    targets.forEach(el => el.classList.add('reveal'));
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    targets.forEach(el => io.observe(el));
  }

  /* ---------- Four walls ---------- */
  const WALLS = {
    room: {
      title: 'Room',
      body: 'The card has 24 GB of video memory. After the driver and CUDA take their share, about 24,122 MB is left for the model, its notes, and everything else.'
    },
    desks: {
      title: 'Tiny desks',
      body: 'Each of the 82 workshops shares 65,536 registers across its threads. A kernel has to stay at or below 64 registers per thread, or it spills onto slow local memory.'
    },
    math: {
      title: 'The right math',
      body: 'Ampere chips have fast native 8-bit integer (INT8) Tensor Cores. Hand them bloated 16-bit floats and those fast lanes sit idle.'
    },
    road: {
      title: 'One narrow road',
      body: 'Memory bandwidth is about 936 GB/s. When one person is chatting, each word has to travel down that road, and the math engines mostly wait.'
    }
  };

  $$('.wall-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.wall;
      const info = WALLS[key];
      if (!info) return;
      $$('.wall-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      $('#wallTitle').textContent = info.title;
      $('#wallBody').textContent = info.body;
      $$('.wallbar').forEach(bar => bar.classList.toggle('lit', bar.dataset.wall === key));
    });
  });

  /* ---------- Old way / Tundra's way ---------- */
  $$('input[name="way"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const isOld = checked('way') === 'old';
      $('#wayOld').hidden = !isOld;
      $('#wayFrost').hidden = isOld;
    });
  });

  /* ---------- FROST anatomy ---------- */
  const FROST = {
    f3: {
      title: 'FROST3',
      size: '60 bytes per 128 weights · 3.75 bits per weight',
      total: 60,
      bytes: [
        { n: 2, color: '#ffc94a', label: 'Scale, 2 bytes (its sign picks the bank)' },
        { n: 10, color: '#5b9bff', label: 'Group table index, 10 bytes (16 groups × 5 bits)' },
        { n: 48, color: '#ff7a5e', label: 'Weight codes, 48 bytes (128 × 3 bits)' }
      ],
      note: 'Each group of 8 weights shares one 5-bit table index, which can point to 32 possible tables. Every weight is a 3-bit code that looks up its value in that table. The sign of the 2-byte scale picks bank 0 or bank 1.',
      grid: true,
      caption: 'Each block of 8 is one group, and neighbouring groups alternate colour. The sign of the 2-byte scale picks one bank for the whole block.'
    },
    f4: {
      title: 'FROST4',
      size: '74 bytes per 128 weights · 4.625 bits per weight',
      total: 74,
      bytes: [
        { n: 2, color: '#ffc94a', label: 'Scale, 2 bytes (its sign picks the bank)' },
        { n: 8, color: '#5b9bff', label: 'Group table index, 8 bytes (16 groups × 4 bits)' },
        { n: 64, color: '#ff7a5e', label: 'Signed weights, 64 bytes (128 × 4 bits)' }
      ],
      note: 'Each group of 8 weights gets a 4-bit table index, and every weight is stored as a signed 4-bit value. That is 74 bytes for 128 numbers, tuned with calibration-aware GPTAQ so the little brain stays close to the big one.',
      grid: true,
      caption: 'Each block of 8 is one group, and neighbouring groups alternate colour. The sign of the 2-byte scale picks one bank for the whole block.'
    },
    f35: {
      title: 'FROST3.5',
      size: '194 bytes per three blocks · about 4.04 bits per weight',
      note: 'Gate and up keep the smaller 3.75-bit blocks, because their mistakes stay inside the expert\u2019s own activation. The down projection gets the bigger 4.625-bit blocks, because it adds straight back into the model\u2019s main path, where mistakes echo through every later layer. That costs only about 0.29 extra bits over FROST3 on average.',
      grid: false,
      caption: 'Three 128-weight blocks, one per projection. The down projection gets the richer 4-bit blocks.'
    }
  };

  const BANK_PALETTES = [
    ['#3fca92', '#9fe6c8'],
    ['#8a7df0', '#c3bbff']
  ];

  const blockGrid = $('#blockGrid');
  const asym = $('#asym');
  const bankWrap = $('#bankWrap');
  const byteBar = $('#byteBar');
  const byteLegend = $('#byteLegend');

  const ASYM_HTML =
    '<div class="asym-row"><span>Gate</span><div class="asym-track"><div class="asym-fill" style="width:81%;background:#ffd35e"></div></div><span class="asym-tag">3.75 bits</span></div>' +
    '<div class="asym-row"><span>Up</span><div class="asym-track"><div class="asym-fill" style="width:81%;background:#ffd35e"></div></div><span class="asym-tag">3.75 bits</span></div>' +
    '<div class="asym-row"><span>Down</span><div class="asym-track"><div class="asym-fill" style="width:100%;background:#ff7a5e"></div></div><span class="asym-tag">4.625 bits</span></div>';

  function renderFrost() {
    const key = checked('frost');
    const data = FROST[key];
    const bank = Number(checked('bank'));

    $('#frostTitle').textContent = data.title;
    $('#frostSize').textContent = data.size;
    $('#frostNote').textContent = data.note;
    $('#gridCaption').textContent = data.caption;

    blockGrid.hidden = !data.grid;
    asym.hidden = data.grid;
    bankWrap.hidden = !data.grid;
    byteBar.hidden = !data.grid;
    byteLegend.hidden = !data.grid;

    if (data.grid) {
      const palette = BANK_PALETTES[bank];
      let html = '';
      for (let row = 0; row < 8; row++) {
        html += '<div class="block-row">';
        for (let half = 0; half < 2; half++) {
          const group = row * 2 + half;
          html += '<div class="block-group" style="--c:' + palette[group % 2] + '">';
          for (let k = 0; k < 8; k++) html += '<span></span>';
          html += '</div>';
        }
        html += '</div>';
      }
      blockGrid.innerHTML = html;
      byteBar.innerHTML = data.bytes.map(b =>
        '<span style="width:' + (b.n / data.total * 100).toFixed(1) + '%;background:' + b.color + '"></span>'
      ).join('');
      byteLegend.innerHTML = data.bytes.map(b =>
        '<li><i style="background:' + b.color + '"></i>' + b.label + '</li>'
      ).join('');
    } else {
      blockGrid.innerHTML = '';
      byteBar.innerHTML = '';
      byteLegend.innerHTML = '';
      asym.innerHTML = ASYM_HTML;
    }
  }
  $$('input[name="frost"], input[name="bank"]').forEach(r => r.addEventListener('change', renderFrost));
  renderFrost();

  /* ---------- Confident flips chart ---------- */
  const FLIPS = {
    main: {
      scale: '24,249 token positions · 48 prompts',
      max: 305,
      rows: [
        { name: 'FROST4', size: '20.46 GB', v: 94, c: '#ff5a3c', sub: 'Mean TV 0.03309 · worst 1% 0.4259 · 9 flips at 90%+ confidence' },
        { name: 'UD-IQ4_XS', size: '19.11 GB', v: 125, c: '#8ea6bc', sub: 'Mean TV 0.03637 · worst 1% 0.4761 · 12 flips at 90%+ confidence' },
        { name: 'FROST3.5', size: '18.28 GB', v: 162, c: '#1f6feb', sub: 'Worst 1% 0.4973 · 11 flips at 90%+ confidence' },
        { name: 'FROST3', size: '17.18 GB', v: 194, c: '#7a6bf0', sub: 'Worst 1% 0.5535 · 17 flips at 90%+ confidence' },
        { name: 'IQ3_S', size: '', v: 248, c: '#b8c6d3', sub: 'Conventional 3-bit baseline', muted: true },
        { name: 'IQ3_XXS', size: '', v: 305, c: '#c9d4de', sub: 'Conventional 3-bit baseline', muted: true }
      ],
      footnote: 'FROST4 cuts confident flips by 25% versus UD-IQ4_XS (94 against 125) and trims the worst 1% drift (0.4259 against 0.4761). FROST3.5 cuts them by 35% versus IQ3_S and 47% versus IQ3_XXS, while being 0.83 GB smaller than UD-IQ4_XS. That little saving is what lets the full 262K-token conversation fit on one 24 GB card.'
    },
    holdout: {
      scale: '7,738 held-out token positions · 32 prompts',
      max: 39,
      rows: [
        { name: 'FROST4', size: '20.46 GB', v: 17, c: '#ff5a3c', sub: 'Mean TV 0.03101 · worst 1% 0.3968 · 0 flips at 90%+ confidence' },
        { name: 'UD-IQ4_XS', size: '19.11 GB', v: 22, c: '#8ea6bc', sub: 'Mean TV 0.03342 · worst 1% 0.4455 · 2 flips at 90%+ confidence' },
        { name: 'FROST3.5', size: '18.28 GB', v: 31, c: '#1f6feb', sub: 'Worst 1% 0.4878 · 3 flips at 90%+ confidence' },
        { name: 'FROST3', size: '17.18 GB', v: 39, c: '#7a6bf0', sub: 'Worst 1% 0.5127 · 4 flips at 90%+ confidence' }
      ],
      footnote: 'On the held-out prompts, FROST4 had 17 confident flips and none at 90%+ confidence, against 22 for UD-IQ4_XS. The two IQ3 baselines were only reported for the main set.'
    }
  };

  function renderFlips() {
    const key = checked('flips');
    const data = FLIPS[key];
    const chart = $('#flipChart');

    $('#flipScale').textContent = data.scale;
    $('#flipFootnote').textContent = data.footnote;

    chart.innerHTML = data.rows.map(r => {
      const w = (r.v / data.max * 100).toFixed(1);
      return '<div class="flip-row' + (r.muted ? ' muted' : '') + '">' +
        '<div class="flip-top">' +
          '<span class="flip-name">' + r.name + '</span>' +
          (r.size ? '<span class="flip-size">' + r.size + '</span>' : '') +
          '<span class="flip-val">' + r.v + ' flips</span>' +
        '</div>' +
        '<div class="flip-track"><div class="flip-bar" data-w="' + w + '" style="--c:' + r.c + '"></div></div>' +
        '<p class="flip-sub">' + r.sub + '</p>' +
      '</div>';
    }).join('');

    requestAnimationFrame(() => {
      $$('.flip-bar', chart).forEach(bar => { bar.style.width = bar.dataset.w + '%'; });
    });
  }
  $$('input[name="flips"]').forEach(r => r.addEventListener('change', renderFlips));
  renderFlips();

  /* ---------- 24 GB budget ---------- */
  const BUDGET = {
    f3: {
      peak: 22377, free: 1745, ok: true,
      ctxLabel: '262,144-token context', ctxSub: 'all on the GPU',
      status: 'Room to breathe.',
      note: 'The full 262,144-token conversation fits in video memory with about 1,745 MB to spare. Even a 229,376-token FP16 cache would fit.'
    },
    f35: {
      peak: 23553, free: 569, ok: true,
      ctxLabel: '261,888-token context', ctxSub: 'all on the GPU',
      status: 'Just above the line.',
      note: 'The full conversation fits with about 569 MB free, just above the 512 MB safety floor. After reading 261,888 tokens it still writes 189.6 words a second. Shorter prompts run at 224 to 238 words a second.'
    }
  };
  const F4_MODES = {
    stream: {
      peak: 23366, free: 756, ok: true,
      ctxLabel: '262,144-token context', ctxSub: 'older KV pages ride in pinned RAM',
      status: 'Fits with room to spare.',
      note: 'Keep every expert on the GPU and stream only older key-value pages between a small hot window in video memory (about 990 MB) and 2.58 GB of pinned host RAM. That unlocks the full 262,144-token window with about 756 MB free, and decode still runs at 195.6 to 226.8 words a second.'
    },
    all: {
      peak: 24285, free: null, ok: false,
      ctxLabel: '131,072-token context', ctxSub: 'everything in video memory',
      status: 'Too close to the edge.',
      note: 'The first try put everything in video memory at 131,072 tokens and peaked at 24,285 MB. That is under the 512 MB safety floor, so one big image or prefill could crash it. This is why Tundra streams the older key-value pages instead.'
    }
  };

  function renderBudget() {
    const profile = checked('profile');
    const f4modes = $('#f4modes');
    let d;
    if (profile === 'f4') {
      f4modes.hidden = false;
      d = F4_MODES[checked('f4mode')];
    } else {
      f4modes.hidden = true;
      d = BUDGET[profile];
    }

    const fill = $('#budgetFill');
    const pct = Math.min(100, d.peak / 24122 * 100);
    fill.classList.toggle('bad', !d.ok);
    fill.style.width = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = pct.toFixed(1) + '%'; }));

    $('#budgetPeak').textContent = fmt(d.peak) + ' MB';
    $('#budgetFree').textContent = d.free === null ? 'Below the floor' : fmt(d.free) + ' MB';
    $('#budgetCtxLabel').textContent = d.ctxLabel;
    $('#budgetCtxSub').textContent = d.ctxSub;

    const status = $('#budgetStatus');
    status.textContent = d.status;
    status.classList.toggle('ok', d.ok);
    status.classList.toggle('bad', !d.ok);
    $('#budgetNote').textContent = d.note;
  }
  $$('input[name="profile"], input[name="f4mode"]').forEach(r => r.addEventListener('change', renderBudget));
  renderBudget();

  /* ---------- Sampling trap ---------- */
  const TRAP = {
    pure: {
      num: '167', w: 100,
      note: 'Greedy and pure temperature keep a fused GPU Gumbel-max sampler inside the captured CUDA graph. All 16 tree branches stay on, at about 157 to 167 words per second across queued requests.'
    },
    filtered: {
      num: '41', w: 24.6,
      note: 'Turn on top_p below 1.0, top_k above 0, or min_p above 0, and the runner cuts and renormalizes every branch. The fast path breaks and the request quietly falls back to serial mode: one word at a time, no guessing, about 41 words per second. That is roughly 4 times slower with the exact same hardware and weights.'
    }
  };

  function renderTrap() {
    const d = TRAP[checked('trap')];
    $('#trapNum').textContent = d.num;
    $('#trapNote').textContent = d.note;
    $('#trapFill').style.width = d.w + '%';
  }
  $$('input[name="trap"]').forEach(r => r.addEventListener('change', renderTrap));
  renderTrap();

  /* ---------- Crowd crossover ---------- */
  const CROWD = {
    '4': {
      p1: { wall: 4.62, ttft: 3.59, agg: 166.3 },
      p16: { wall: 5.62, ttft: 1.06, agg: 136.7 },
      note: 'With only 4 requests, one-at-a-time guessing wins the whole job: 4.62 s against 5.62 s. Sixteen guess words already fill the math cores better than 4 real requests do.'
    },
    '8': {
      p1: { wall: 9.16, ttft: 7.88, agg: 167.7 },
      p16: { wall: 7.10, ttft: 2.11, agg: 216.4 },
      note: 'At 8 requests the crowd lane takes over: 7.10 s against 9.16 s, and the worst wait for a first word drops from 7.88 s to 2.11 s.'
    },
    '16': {
      p1: { wall: 18.38, ttft: 16.65, agg: 167.2 },
      p16: { wall: 10.04, ttft: 4.27, agg: 306.1 },
      note: 'At 16 requests the crowd lane wins on every axis: 1.83 times faster to finish, 3.9 times shorter worst wait, 1.83 times more words per second, and 1.66 times faster prompt reading.'
    }
  };

  function renderCrowd() {
    const n = checked('crowd');
    const d = CROWD[n];
    const metrics = [
      { key: 'wall', title: 'Finish time', hint: 'seconds, lower is better', lower: true, f: v => v.toFixed(2) + ' s' },
      { key: 'ttft', title: 'Worst wait for first word', hint: 'seconds, lower is better', lower: true, f: v => v.toFixed(2) + ' s' },
      { key: 'agg', title: 'Words per second for all', hint: 'higher is better', lower: false, f: v => v.toFixed(1) }
    ];

    const grid = $('#crowdGrid');
    grid.innerHTML = metrics.map(m => {
      const a = d.p1[m.key], b = d.p16[m.key];
      const max = Math.max(a, b);
      const wa = (a / max * 100).toFixed(1);
      const wb = (b / max * 100).toFixed(1);
      const aWin = m.lower ? a < b : a > b;
      const bWin = !aWin;
      return '<div class="metric">' +
        '<h3>' + m.title + '</h3>' +
        '<p class="metric-hint">' + m.hint + '</p>' +
        '<div class="mrow one' + (aWin ? ' win' : '') + '">' +
          '<div class="mrow-top"><span class="mname">One at a time</span><span class="mval">' + m.f(a) + '</span></div>' +
          '<div class="mtrack"><div class="mbar" data-w="' + wa + '"></div></div>' +
        '</div>' +
        '<div class="mrow crowd' + (bWin ? ' win' : '') + '">' +
          '<div class="mrow-top"><span class="mname">Crowd lane</span><span class="mval">' + m.f(b) + '</span></div>' +
          '<div class="mtrack"><div class="mbar" data-w="' + wb + '"></div></div>' +
        '</div>' +
      '</div>';
    }).join('');

    requestAnimationFrame(() => {
      $$('.mbar', grid).forEach(bar => { bar.style.width = bar.dataset.w + '%'; });
    });
    $('#crowdNote').textContent = d.note;
  }
  $$('input[name="crowd"]').forEach(r => r.addEventListener('change', renderCrowd));
  renderCrowd();

  /* ---------- Tidy rooms ---------- */
  const TIDY = {
    shared: {
      decode: 145, prefill: 1524, wait: 2743,
      note: 'Two services fight over the same physical cores and caches. Host threads wait 2,743 ms per request just to get a turn.'
    },
    own: {
      decode: 263, prefill: 2930, wait: 1.4,
      note: 'Each service gets its own cores, and container cpuset limits are respected. Decode rises 81 percent, prompt reading rises 92 percent, and the wait drops to 1.4 ms.'
    }
  };

  function renderTidy() {
    const key = checked('tidy');
    const d = TIDY[key];
    const rows = [
      { title: 'Decode speed', hint: 'words per second', v: d.decode, f: fmt(d.decode) + ' words/s' },
      { title: 'Prompt reading', hint: 'words per second', v: d.prefill, f: fmt(d.prefill) + ' words/s' },
      { title: 'Scheduling wait', hint: 'milliseconds per request', v: d.wait, f: fmt(d.wait) + ' ms' }
    ];
    const maxes = { 'Decode speed': 263, 'Prompt reading': 2930, 'Scheduling wait': 2743 };

    const wrap = $('#tidyMetrics');
    wrap.innerHTML = rows.map(r => {
      const w = Math.max(1.2, r.v / maxes[r.title] * 100).toFixed(1);
      return '<div class="tidy-row">' +
        '<div class="mrow-top"><span class="mname">' + r.title + '</span><span class="mval">' + r.f + '</span></div>' +
        '<div class="mtrack"><div class="mbar" data-w="' + w + '" style="background:' + (key === 'own' ? '#ff5a3c' : '#8ea6bc') + '"></div></div>' +
      '</div>';
    }).join('');

    requestAnimationFrame(() => {
      $$('.mbar', wrap).forEach(bar => { bar.style.width = bar.dataset.w + '%'; });
    });
    $('#tidyNote').textContent = d.note;
  }
  $$('input[name="tidy"]').forEach(r => r.addEventListener('change', renderTidy));
  renderTidy();

})();
