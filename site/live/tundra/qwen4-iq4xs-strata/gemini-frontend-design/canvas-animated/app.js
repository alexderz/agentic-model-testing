/* Tundra on Ampere: teaching canvas behaviors */
(function () {
  'use strict';

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function fmt(value, decimals) {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: decimals || 0,
      maximumFractionDigits: decimals || 0
    });
  }

  /* ---------- header: scrolled state + progress ---------- */
  var head = $('#siteHead');
  var progressFill = $('#progressFill');
  var scrollTicking = false;

  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(function () {
      var y = window.scrollY || document.documentElement.scrollTop;
      if (head) head.classList.toggle('scrolled', y > 24);
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (progressFill) {
        progressFill.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
      }
      scrollTicking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- count-up numbers ---------- */
  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-countup'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    if (isNaN(target)) return;
    if (reducedMotion || el.__counted) {
      el.textContent = fmt(target, decimals);
      el.__counted = true;
      return;
    }
    el.__counted = true;
    var dur = 1000;
    var start = null;
    function tick(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(target * eased, decimals);
      if (p < 1) window.requestAnimationFrame(tick);
      else el.textContent = fmt(target, decimals);
    }
    window.requestAnimationFrame(tick);
  }

  /* ---------- chart geometry: precompute CSS vars ---------- */
  $$('.fbar-fill[data-w]').forEach(function (el) { el.style.setProperty('--w', el.getAttribute('data-w') + '%'); });
  $$('.gbar[data-h]').forEach(function (el) { el.style.setProperty('--h', el.getAttribute('data-h') + '%'); });
  $$('.ttft-fill[data-w]').forEach(function (el) { el.style.setProperty('--w', el.getAttribute('data-w') + '%'); });
  $$('.tm-fill[data-w]').forEach(function (el) { el.style.setProperty('--w', el.getAttribute('data-w') + '%'); });

  /* ---------- intersection observers ---------- */
  var revealIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        revealIO.unobserve(entry.target);
      }
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach(function (el) { revealIO.observe(el); });

  var countIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        countUp(entry.target);
        countIO.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });
  $$('[data-countup]').forEach(function (el) { countIO.observe(el); });

  /* ---------- block grid: 16 groups x 8 weights ---------- */
  var bgGroups = $('#bgGroups');
  if (bgGroups) {
    var frag = document.createDocumentFragment();
    for (var g = 0; g < 16; g++) {
      var group = document.createElement('div');
      group.className = 'bg-group';
      group.style.setProperty('--g', g);
      for (var w = 0; w < 8; w++) {
        var cell = document.createElement('div');
        cell.className = 'bg-cell';
        group.appendChild(cell);
      }
      frag.appendChild(group);
    }
    bgGroups.appendChild(frag);
  }

  /* ---------- segmented control wiring ---------- */
  function wireSeg(name, handler) {
    var seg = $('[data-seg="' + name + '"]');
    if (!seg) return;
    seg.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.seg-btn');
      if (!btn || !seg.contains(btn)) return;
      $$('.seg-btn', seg).forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      handler(btn.getAttribute('data-value'));
    });
  }

  /* ---------- FROST format switcher ---------- */
  var FROST = {
    f3: {
      scale: 2, group: 10, index: 48, total: 60, bpw: '3.75', type: 'GGUF type 160',
      legendGroup: '16 group table indices · 10 B (16 × 5 bits)',
      legendIndex: '128 weight lookup indices · 48 B (128 × 3 bits)',
      note: 'Three-bit codebook lookup indices, one per weight, plus a 5-bit table index per group of 8. Smallest routed-expert footprint of the native formats: 17.18 GB main shard.',
      barClass: ''
    },
    f4: {
      scale: 2, group: 8, index: 64, total: 74, bpw: '4.625', type: 'GGUF type 161',
      legendGroup: '16 group table indices · 8 B (16 × 4 bits)',
      legendIndex: '128 signed 4-bit values · 64 B (128 × 4 bits)',
      note: 'Signed 4-bit values instead of 3-bit indices, for a 4.625 bpw routed-expert block. 20.46 GB main shard, and the best fidelity of anything measured here.',
      barClass: ''
    },
    f35: {
      scale: 2, group: 8, index: 64, total: 74, bpw: '4.04 avg', type: 'mixed: type 160 + type 161',
      legendGroup: 'down projection: FROST4 block · 8 B group table',
      legendIndex: 'down projection: 64 B of 4-bit values',
      note: 'Asymmetric projection packing. gate and up stay at FROST3 (3.75 bpw) because their errors stay inside the expert activation, while down gets FROST4 (4.625 bpw) because it writes straight into the residual stream. +0.875 bpw on down alone costs only ~0.29 bpw on average and recovers disproportionate accuracy. Bar shows the FROST4 down-projection block.',
      barClass: 'mixed'
    }
  };

  wireSeg('frost', function (value) {
    var d = FROST[value];
    if (!d) return;
    var total = d.total;
    var segScale = $('#segScale'), segGroup = $('#segGroup'), segIndex = $('#segIndex');
    var byteBar = $('#byteBar');
    if (segScale) segScale.style.width = (d.scale / total * 100) + '%';
    if (segGroup) segGroup.style.width = (d.group / total * 100) + '%';
    if (segIndex) segIndex.style.width = (d.index / total * 100) + '%';
    if (byteBar) byteBar.setAttribute('data-format', value);
    var el;
    if ((el = $('#formatBytes'))) el.textContent = String(d.total);
    if ((el = $('#formatBpw'))) el.textContent = d.bpw;
    if ((el = $('#formatType'))) el.textContent = d.type;
    if ((el = $('#legendGroup'))) el.textContent = d.legendGroup;
    if ((el = $('#legendIndex'))) el.textContent = d.legendIndex;
    if ((el = $('#formatNote'))) el.textContent = d.note;
  });
  // initialize default widths so the bar is correct before any click
  (function () {
    var d = FROST.f3, total = d.total;
    var segScale = $('#segScale'), segGroup = $('#segGroup'), segIndex = $('#segIndex');
    if (segScale) segScale.style.width = (d.scale / total * 100) + '%';
    if (segGroup) segGroup.style.width = (d.group / total * 100) + '%';
    if (segIndex) segIndex.style.width = (d.index / total * 100) + '%';
  })();

  /* ---------- codebook bank flip widget ---------- */
  var bankSign = $('#bankSign'), bankTarget = $('#bankTarget'), bankWidget = $('#bankWidget');
  if (bankSign && bankTarget && bankWidget) {
    var bank = 0;
    var flipBank = function () {
      bank = bank ? 0 : 1;
      bankSign.textContent = String(bank);
      bankSign.classList.toggle('is-one', bank === 1);
      bankTarget.textContent = 'codebook bank ' + bank;
    };
    if (!reducedMotion) {
      var bankTimer = null;
      var bankIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && bankTimer === null) {
            bankTimer = window.setInterval(flipBank, 2600);
          } else if (!entry.isIntersecting && bankTimer !== null) {
            window.clearInterval(bankTimer);
            bankTimer = null;
          }
        });
      }, { threshold: 0.4 });
      bankIO.observe(bankWidget);
    }
  }

  /* ---------- VRAM budget switcher ---------- */
  var SCALE_MB = 24576;
  var USABLE_MB = 24122;
  var FLOOR_MB = 512;
  var PROFILES = {
    p3: {
      shard: 17180, kv: 5197, peak: 22377, free: '1,745',
      ctx: '262,144-token KV, fully on GPU',
      status: 'Clears the 512 MB floor with room to spare. Fits the full 262,144-token KV cache, and even 229,376 tokens in FP16 KV at 24,169 MB peak.',
      bad: false
    },
    p35: {
      shard: 18280, kv: 5273, peak: 23553, free: '569',
      ctx: '262,144-token KV, fully on GPU',
      status: 'Clears the 512 MB floor. Still generates at 189.6 tok/s after reading 261,888 tokens, and 224–238 tok/s on shorter prompts.',
      bad: false
    },
    p4: {
      shard: 20460, kv: 3825, peak: 24285, free: '~304',
      ctx: '131,072 tokens if packed all-VRAM',
      status: 'Peaks at 24,285 MB, past the ~24,122 MB usable ceiling, leaving only ~304 MB free. The 512 MB operational floor fails. The fix below keeps all 10,240 experts on the GPU.',
      bad: true
    }
  };

  var fixPanel = $('#fixPanel');
  wireSeg('vram', function (value) {
    var d = PROFILES[value];
    if (!d) return;
    var segShard = $('#segShard'), segKv = $('#segKv'), segHead = $('#segHead');
    var peakMark = $('#budgetPeak'), peakLabel = $('#budgetPeakLabel');
    var usable = $('#budgetUsable'), floor = $('#budgetFloor');
    var pct = function (mb) { return Math.min(100, mb / SCALE_MB * 100); };

    if (usable) usable.style.left = pct(USABLE_MB) + '%';
    if (floor) {
      floor.style.left = pct(USABLE_MB - FLOOR_MB) + '%';
      floor.style.width = (FLOOR_MB / SCALE_MB * 100) + '%';
    }
    if (segShard) { segShard.style.width = pct(d.shard) + '%'; }
    if (segKv) { segKv.style.left = pct(d.shard) + '%'; segKv.style.width = pct(d.kv) + '%'; }
    if (segHead) {
      var headEnd = USABLE_MB - FLOOR_MB; // 23,610 MB safe ceiling
      var headWidth = Math.max(0, headEnd - d.peak);
      segHead.style.left = pct(d.peak) + '%';
      segHead.style.width = pct(headWidth) + '%';
    }
    if (peakMark) {
      peakMark.style.left = pct(d.peak) + '%';
      var over = d.peak > USABLE_MB;
      peakMark.classList.toggle('is-over', over);
      peakMark.classList.toggle('flip', pct(d.peak) > 78);
    }
    if (peakLabel) peakLabel.textContent = fmt(d.peak) + ' MB peak';
    var el;
    if ((el = $('#brPeak'))) el.textContent = fmt(d.peak);
    if ((el = $('#brFree'))) el.textContent = d.free;
    if ((el = $('#brCtx'))) el.textContent = d.ctx;
    var status = $('#brStatus');
    if (status) {
      status.textContent = d.status;
      status.classList.toggle('is-bad', d.bad);
    }
    if (fixPanel) {
      if (d.bad) {
        fixPanel.hidden = false;
        fixPanel.classList.add('in-view'); // panels are hidden at load; reveal without scroll
      } else {
        fixPanel.hidden = true;
      }
    }
  });
  // initialize with the default FROST3.5 profile
  (function () {
    var d = PROFILES.p35;
    var segShard = $('#segShard'), segKv = $('#segKv'), segHead = $('#segHead');
    var peakMark = $('#budgetPeak'), peakLabel = $('#budgetPeakLabel');
    var usable = $('#budgetUsable'), floor = $('#budgetFloor');
    var pct = function (mb) { return Math.min(100, mb / SCALE_MB * 100); };
    if (usable) usable.style.left = pct(USABLE_MB) + '%';
    if (floor) {
      floor.style.left = pct(USABLE_MB - FLOOR_MB) + '%';
      floor.style.width = (FLOOR_MB / SCALE_MB * 100) + '%';
    }
    if (segShard) segShard.style.width = pct(d.shard) + '%';
    if (segKv) { segKv.style.left = pct(d.shard) + '%'; segKv.style.width = pct(d.kv) + '%'; }
    if (segHead) {
      segHead.style.left = pct(d.peak) + '%';
      segHead.style.width = pct(Math.max(0, USABLE_MB - FLOOR_MB - d.peak)) + '%';
    }
    if (peakMark) {
      peakMark.style.left = pct(d.peak) + '%';
      peakMark.classList.toggle('flip', pct(d.peak) > 78);
    }
    if (peakLabel) peakLabel.textContent = fmt(d.peak) + ' MB peak';
  })();

  /* ---------- sampling trap switcher ---------- */
  var trapTok = $('#trapTok');
  function tweenTok(from, to) {
    if (!trapTok) return;
    if (reducedMotion) { trapTok.textContent = String(to); return; }
    var start = null, dur = 650;
    function tick(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      trapTok.textContent = String(Math.round(from + (to - from) * eased));
      if (p < 1) window.requestAnimationFrame(tick);
    }
    window.requestAnimationFrame(tick);
  }
  wireSeg('sampling', function (value) {
    var mode = $('#trapMode'), detail = $('#trapDetail'), gauge = $('#trapGauge');
    var current = parseInt(trapTok && trapTok.textContent, 10) || 167;
    if (value === 'pure') {
      if (mode) { mode.textContent = 'graph mode · fused GPU Gumbel-max inside the captured CUDA graph'; mode.classList.remove('is-bad'); }
      if (detail) detail.textContent = 'T = 0 and pure-temperature sampling (top_k = 0, top_p = 1.0, min_p = 0.0) keep the fast path intact. PASTree-16 stays 100% active at roughly 157–167 tok/s across queued requests.';
      if (gauge) { gauge.style.width = '100%'; gauge.classList.remove('is-bad'); }
      tweenTok(current, 167);
    } else {
      if (mode) { mode.textContent = 'serial mode · tau = 1, no drafting'; mode.classList.add('is-bad'); }
      if (detail) detail.textContent = 'Truncating and renormalizing across the 16-branch tree breaks the fast GPU path in the sm_86 Glimmer runner. The request silently drops to serial mode at ~41 tok/s: a 4× throughput collapse with identical hardware and weights.';
      if (gauge) { gauge.style.width = (41 / 167 * 100) + '%'; gauge.classList.add('is-bad'); }
      tweenTok(current, 41);
    }
  });

  /* ---------- CPU core demo ---------- */
  var coresWrap = $('#cores'), coreLabel = $('#coreStateLabel'), coreDemo = $('#coreDemo');
  if (coresWrap) {
    var coreFrag = document.createDocumentFragment();
    for (var c = 0; c < 16; c++) {
      var coreEl = document.createElement('div');
      coreEl.className = 'core';
      coreEl.style.setProperty('--c', c);
      coreFrag.appendChild(coreEl);
    }
    coresWrap.appendChild(coreFrag);
    coresWrap.classList.add('contend');
    var runCoreDemo = function () {
      if (reducedMotion) {
        coresWrap.classList.remove('contend');
        coresWrap.classList.add('partitioned');
        if (coreLabel) { coreLabel.textContent = 'Partitioned: non-overlapping core sets per service'; coreLabel.classList.add('is-ok'); }
        return;
      }
      window.setTimeout(function () {
        coresWrap.classList.remove('contend');
        coresWrap.classList.add('partitioned');
        if (coreLabel) { coreLabel.textContent = 'Partitioned: non-overlapping core sets per service'; coreLabel.classList.add('is-ok'); }
      }, 2800);
    };
    if (coreDemo) {
      var coreIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            runCoreDemo();
            coreIO.disconnect();
          }
        });
      }, { threshold: 0.35 });
      coreIO.observe(coreDemo);
    }
  }

  /* ---------- hero canvas: token stream into the 3090 ---------- */
  var canvas = $('#heroCanvas');
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = 0, H = 0;
    var packets = [];
    var ripples = [];
    var lastSpawn = 0;
    var frames = 0;
    var running = false;
    var rafId = null;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      W = Math.max(320, rect.width);
      H = Math.max(160, rect.height);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function chipRect() {
      var cw = Math.min(240, W * 0.24);
      var ch = Math.min(170, H * 0.62);
      return { x: W - cw - Math.max(18, W * 0.05), y: (H - ch) / 2, w: cw, h: ch };
    }

    function laneY(i, count) {
      var top = H * 0.16, bottom = H * 0.84;
      return top + (bottom - top) * (i / (count - 1));
    }

    function spawn(now) {
      if (now - lastSpawn < 240) return;
      lastSpawn = now;
      var lane = Math.floor(Math.random() * 5);
      var expert = Math.random() < 0.16;
      packets.push({
        x: -14,
        lane: lane,
        speed: 95 + Math.random() * 70,
        expert: expert,
        size: expert ? 11 : 8
      });
    }

    function drawScene() {
      ctx.clearRect(0, 0, W, H);
      var chip = chipRect();
      var laneCount = 5;

      // memory bank label
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(166, 176, 195, 0.85)';
      ctx.fillText('GDDR6X · ~936 GB/s', 16, H * 0.10);

      // lanes
      ctx.strokeStyle = 'rgba(36, 48, 68, 0.9)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 7]);
      for (var i = 0; i < laneCount; i++) {
        var y = laneY(i, laneCount);
        ctx.beginPath();
        ctx.moveTo(10, y);
        ctx.lineTo(chip.x - 8, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // chip
      ctx.save();
      ctx.shadowColor = 'rgba(242, 163, 60, 0.35)';
      ctx.shadowBlur = 26;
      ctx.fillStyle = '#121926';
      ctx.strokeStyle = 'rgba(242, 163, 60, 0.85)';
      ctx.lineWidth = 2;
      roundRect(ctx, chip.x, chip.y, chip.w, chip.h, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // SM dot grid inside chip
      var cols = 6, rows = 4;
      var padX = chip.w * 0.16, padY = chip.h * 0.22;
      var gapX = (chip.w - padX * 2) / (cols - 1);
      var gapY = (chip.h - padY * 2 - 26) / (rows - 1);
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          var pulse = 0.35 + 0.65 * Math.abs(Math.sin(frames / 34 + r * 1.7 + q * 0.9));
          ctx.fillStyle = 'rgba(90, 215, 230, ' + (0.25 + pulse * 0.5).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(chip.x + padX + q * gapX, chip.y + padY + r * gapY, 3.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.font = '700 15px "Space Grotesk", Inter, sans-serif';
      ctx.fillStyle = '#eaeef6';
      ctx.textAlign = 'center';
      ctx.fillText('RTX 3090', chip.x + chip.w / 2, chip.y + chip.h - 26);
      ctx.font = '500 12px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(166, 176, 195, 0.9)';
      ctx.fillText('sm_86 · 82 SMs', chip.x + chip.w / 2, chip.y + chip.h - 10);
      ctx.textAlign = 'left';

      // packets
      for (var p = packets.length - 1; p >= 0; p--) {
        var pk = packets[p];
        var py = laneY(pk.lane, laneCount);
        ctx.save();
        ctx.shadowColor = pk.expert ? 'rgba(242, 163, 60, 0.9)' : 'rgba(90, 215, 230, 0.8)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = pk.expert ? '#f2a33c' : '#5ad7e6';
        roundRect(ctx, pk.x, py - pk.size / 2, pk.size * 1.7, pk.size, 3);
        ctx.fill();
        ctx.restore();
      }

      // ripples at chip edge
      for (var rp = ripples.length - 1; rp >= 0; rp--) {
        var rip = ripples[rp];
        rip.r += 1.6;
        rip.a -= 0.045;
        if (rip.a <= 0) { ripples.splice(rp, 1); continue; }
        ctx.strokeStyle = 'rgba(242, 163, 60, ' + rip.a.toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function roundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }

    function frame(now) {
      if (!running) return;
      frames++;
      spawn(now);
      var chip = chipRect();
      for (var i = packets.length - 1; i >= 0; i--) {
        var pk = packets[i];
        pk.x += pk.speed / 60;
        if (pk.x >= chip.x - 10) {
          ripples.push({ x: chip.x - 4, y: laneY(pk.lane, 5), r: 2, a: 0.8 });
          packets.splice(i, 1);
        }
      }
      drawScene();
      rafId = window.requestAnimationFrame(frame);
    }

    function start() {
      if (running || reducedMotion) return;
      running = true;
      rafId = window.requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (rafId !== null) { window.cancelAnimationFrame(rafId); rafId = null; }
    }

    function staticFrame() {
      resize();
      var chip = chipRect();
      var laneCount = 5;
      var fixed = [
        { x: W * 0.12, lane: 0, expert: false, size: 8 },
        { x: W * 0.34, lane: 1, expert: false, size: 8 },
        { x: W * 0.55, lane: 2, expert: true, size: 11 },
        { x: W * 0.25, lane: 3, expert: false, size: 8 },
        { x: W * 0.47, lane: 4, expert: false, size: 8 }
      ];
      var saved = packets;
      packets = fixed;
      drawScene();
      packets = saved;
    }

    resize();
    if (reducedMotion) {
      staticFrame();
    } else {
      var heroIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) start();
          else stop();
        });
      }, { threshold: 0.05 });
      heroIO.observe(canvas);
      window.addEventListener('resize', function () {
        resize();
        if (!running && !reducedMotion) drawScene();
      });
    }

    // test hooks
    window.__heroCanvas = {
      get frames() { return frames; },
      get running() { return running; },
      get packets() { return packets.length; }
    };
  }
})();