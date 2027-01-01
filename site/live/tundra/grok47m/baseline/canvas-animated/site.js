(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function whenVisible(el, onEnter, onLeave) {
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) onEnter(entry);
        else if (onLeave) onLeave(entry);
      });
    }, { threshold: 0.25 });
    io.observe(el);
  }

  $$(".reveal").forEach((el) => {
    whenVisible(el, () => el.classList.add("in"));
  });

  const bar = $("#readbar");
  function onScroll() {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, h.scrollTop / max)) : 0;
    bar.style.transform = "scaleX(" + p + ")";
  }
  document.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const tocLinks = $$(".toc a");
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      tocLinks.forEach((a) => {
        const on = a.getAttribute("href") === "#" + entry.target.id;
        if (on) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
    });
  }, { rootMargin: "-40% 0px -50% 0px", threshold: 0 });
  tocLinks.forEach((a) => {
    const id = a.getAttribute("href").slice(1);
    const section = document.getElementById(id);
    if (section) spy.observe(section);
  });

  const sms = $("#sms");
  for (let i = 0; i < 82; i++) {
    const cell = document.createElement("i");
    cell.style.setProperty("--i", String(i));
    sms.appendChild(cell);
  }

  const detourSteps = [
    {
      bad: "Reading packed low-bit weights out of GDDR6X.",
      good: "Reading one FROST block out of GDDR6X.",
      badWidth: "30%",
      goodWidth: "30%",
      badOver: false
    },
    {
      bad: "Every weight is unpacked into FP16 in registers. Past 64 per thread, occupancy drops or the kernel spills.",
      good: "The codebook is decoded in shared memory. Registers stay at or under 64.",
      badWidth: "88%",
      goodWidth: "62%",
      badOver: true
    },
    {
      bad: "The FP16 tile is fatter than the packed weights, so fewer prompt rows reuse it.",
      good: "Prefill reuses that same decoded weight tile for both passes of a 16-row prompt tile.",
      badWidth: "92%",
      goodWidth: "66%",
      badOver: true
    },
    {
      bad: "The multiply stays on the FP16 path. Ampere's INT8 Tensor Cores never see these weights.",
      good: "Decoded values go into K32 INT8 Tensor Core math. Still ≤ 64 registers, and no local-memory spill.",
      badWidth: "84%",
      goodWidth: "66%",
      badOver: true
    }
  ];

  let detourStep = 1;
  let detourTimer = null;
  let detourPlaying = !reduce;

  function setDetour(step) {
    detourStep = step;
    const spec = detourSteps[step];
    $$(".lane-bad .stages li").forEach((li, i) => li.classList.toggle("on", i === step));
    $$(".lane-good .stages li").forEach((li, i) => li.classList.toggle("on", i === step));
    const badFill = $("#bad-fill");
    const goodFill = $("#good-fill");
    badFill.style.width = spec.badWidth;
    goodFill.style.width = spec.goodWidth;
    badFill.classList.toggle("over", spec.badOver);
    $("#bad-cap").textContent = spec.bad;
    $("#good-cap").textContent = spec.good;
    $("#detour-count").textContent = "Step " + (step + 1) + " of 4";
  }

  function stopDetour() {
    if (detourTimer) clearInterval(detourTimer);
    detourTimer = null;
  }
  function startDetour() {
    stopDetour();
    if (!detourPlaying || reduce) return;
    detourTimer = setInterval(() => setDetour((detourStep + 1) % detourSteps.length), 1700);
  }
  setDetour(1);
  if (reduce) {
    detourPlaying = false;
    playBtn.setAttribute("aria-pressed", "false");
    playBtn.textContent = "Paused";
  }
  $("#detour-step").addEventListener("click", () => {
    setDetour((detourStep + 1) % detourSteps.length);
  });
  const playBtn = $("#detour-play");
  playBtn.addEventListener("click", () => {
    detourPlaying = !detourPlaying;
    playBtn.setAttribute("aria-pressed", detourPlaying ? "true" : "false");
    playBtn.textContent = detourPlaying ? "Playing" : "Paused";
    if (detourPlaying) startDetour();
    else stopDetour();
  });
  whenVisible($("#mismatch"), () => { if (detourPlaying) startDetour(); }, () => stopDetour());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopDetour();
    else if (detourPlaying) startDetour();
  });

  const FROST = {
    "3": {
      bpw: "3.75",
      unit: "bits / weight",
      formula: "2 + (16 × 5) / 8 + (128 × 3) / 8 = 2 + 10 + 48 = 60 bytes. 60 × 8 / 128 = 3.75 bpw. GGUF type 160.",
      tapes: [{ name: "FROST3 block", parts: [["scale", 2], ["index", 10], ["payload", 48]] }],
      group: "5-bit codebook-table index, then 8 weights × a 3-bit lookup.",
      explore: true
    },
    "4": {
      bpw: "4.625",
      unit: "bits / weight",
      formula: "2 + (16 × 4) / 8 + (128 × 4) / 8 = 2 + 8 + 64 = 74 bytes. 74 × 8 / 128 = 4.625 bpw. GGUF type 161.",
      tapes: [{ name: "FROST4 block", parts: [["scale", 2], ["index", 8], ["payload", 64]] }],
      group: "4-bit codebook-table index, then 8 weights stored as signed 4-bit values.",
      explore: true
    },
    "3.5": {
      bpw: "~4.04",
      unit: "bits / routed weight",
      formula: "Gate and up stay FROST3 (3.75). Down is FROST4 (4.625). The extra 0.875 bpw sits only on down, about 0.29 bpw across the expert. If the three projections match in shape, the mean is (3.75 + 3.75 + 4.625) / 3 ≈ 4.04.",
      tapes: [
        { name: "Gate and up · FROST3", parts: [["scale", 2], ["index", 10], ["payload", 48]] },
        { name: "Down · FROST4", parts: [["scale", 2], ["index", 8], ["payload", 64]] }
      ],
      group: "",
      explore: false
    }
  };

  let frostMode = "3";
  let group = 0;
  let bank = 0;

  function paintTape(host, parts) {
    host.replaceChildren();
    parts.forEach(([cls, count]) => {
      for (let i = 0; i < count; i++) {
        const cell = document.createElement("i");
        cell.className = cls;
        host.appendChild(cell);
      }
    });
  }

  function renderFrost() {
    const spec = FROST[frostMode];
    $("#bpw-num").textContent = spec.bpw;
    $("#bpw-unit").textContent = spec.unit;
    $("#formula").textContent = spec.formula;
    const mount = $("#tapes");
    mount.replaceChildren();
    spec.tapes.forEach((tape) => {
      const wrap = document.createElement("div");
      const name = document.createElement("p");
      name.className = "fine";
      name.textContent = tape.name + " · " + tape.parts.reduce((s, p) => s + p[1], 0) + " bytes / 128 weights";
      const grid = document.createElement("div");
      grid.className = "tape";
      paintTape(grid, tape.parts);
      wrap.appendChild(name);
      wrap.appendChild(grid);
      mount.appendChild(wrap);
    });
    const explorer = $("#explorer");
    explorer.hidden = !spec.explore;
    $("#group-note").textContent = spec.group;
    $$("#wgrid i").forEach((cell) => cell.classList.toggle("on", cell.dataset.g === String(group)));
    $("#gnum").textContent = String(group + 1);
    $("#bank-name").textContent = "Bank " + bank;
    $("#banks").dataset.bank = String(bank);
    $$("#frost-modes button").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.mode === frostMode ? "true" : "false");
    });
  }

  const wgrid = $("#wgrid");
  for (let row = 0; row < 8; row++) {
    for (let g = 0; g < 16; g++) {
      const cell = document.createElement("i");
      cell.dataset.g = String(g);
      wgrid.appendChild(cell);
    }
  }
  $$("#frost-modes button").forEach((btn) => {
    btn.addEventListener("click", () => {
      frostMode = btn.dataset.mode;
      renderFrost();
    });
  });
  $("#group").addEventListener("input", (event) => {
    group = Number(event.target.value);
    renderFrost();
  });
  $("#bank").addEventListener("click", () => {
    bank = bank ? 0 : 1;
    $("#bank").setAttribute("aria-pressed", bank ? "true" : "false");
    $("#bank").textContent = bank ? "Showing bank 1" : "Showing bank 0";
    renderFrost();
  });
  renderFrost();

  const QUANTS = [
    { name: "FROST4", tag: "fewest flips", kind: "learned", shard: "20.46 GB", note: "GPTAQ",
      main: { tv: 0.03309, cvar: 0.4259, flips: 94, hi: 9 },
      hold: { tv: 0.03101, cvar: 0.3968, flips: 17, hi: 0 } },
    { name: "UD-IQ4_XS", tag: "GGUF baseline", kind: "base", shard: "19.11 GB", note: "",
      main: { tv: 0.03637, cvar: 0.4761, flips: 125, hi: 12 },
      hold: { tv: 0.03342, cvar: 0.4455, flips: 22, hi: 2 } },
    { name: "FROST3.5", tag: "sweet spot", kind: "learned", shard: "18.28 GB", note: "",
      main: { tv: null, cvar: 0.4973, flips: 162, hi: 11 },
      hold: { tv: null, cvar: 0.4878, flips: 31, hi: 3 } },
    { name: "FROST3", tag: "", kind: "learned", shard: "17.18 GB", note: "",
      main: { tv: null, cvar: 0.5535, flips: 194, hi: 17 },
      hold: { tv: null, cvar: 0.5127, flips: 39, hi: 4 } },
    { name: "IQ3_S", tag: "3-bit baseline", kind: "base", shard: "", note: "",
      main: { tv: null, cvar: null, flips: 248, hi: null },
      hold: { tv: null, cvar: null, flips: null, hi: null } },
    { name: "IQ3_XXS", tag: "3-bit baseline", kind: "base", shard: "", note: "",
      main: { tv: null, cvar: null, flips: 305, hi: null },
      hold: { tv: null, cvar: null, flips: null, hi: null } }
  ];
  const SCALES = { flips: 320, cvar: 0.6, hi: 20, tv: 0.045 };
  const METRIC_LABEL = {
    flips: "strong flips",
    cvar: "CVaR 1%",
    hi: "flips at p ≥ 0.90",
    tv: "mean TV"
  };
  let split = "main";
  let metric = "flips";

  function fmtMetric(key, value) {
    if (value == null) return "—";
    if (key === "tv") return value.toFixed(5);
    if (key === "cvar") return value.toFixed(4);
    return String(value);
  }

  function renderChart() {
    const host = $("#chart");
    host.replaceChildren();
    QUANTS.forEach((q) => {
      const value = q[split][metric];
      const row = document.createElement("div");
      row.className = "chart-row";
      const who = document.createElement("div");
      who.className = "who";
      const name = document.createElement("div");
      name.className = "chart-name";
      name.textContent = q.name;
      if (q.tag) {
        const tag = document.createElement("span");
        tag.className = "tag" + (q.kind === "base" ? " alt" : "");
        tag.textContent = q.tag;
        name.appendChild(tag);
      }
      const meta = document.createElement("div");
      meta.className = "fine";
      meta.textContent = [q.shard, q.note].filter(Boolean).join(" · ");
      who.appendChild(name);
      if (meta.textContent) who.appendChild(meta);

      const mid = document.createElement("div");
      if (value == null) {
        const na = document.createElement("div");
        na.className = "na-note";
        na.textContent = "Not reported for this split.";
        mid.appendChild(na);
      } else {
        const track = document.createElement("div");
        track.className = "track";
        const barEl = document.createElement("span");
        barEl.className = "hbar " + (q.kind === "learned" ? "" : "copper");
        const pct = (value / SCALES[metric]) * 100;
        barEl.style.width = (value === 0 ? 0 : Math.max(1.5, pct)) + "%";
        track.appendChild(barEl);
        mid.appendChild(track);
      }

      const val = document.createElement("div");
      val.className = "mono";
      val.textContent = value == null ? "—" : fmtMetric(metric, value);
      if (metric === "flips" && q[split].hi != null) {
        const sub = document.createElement("div");
        sub.className = "fine";
        sub.textContent = q[split].hi + " at p ≥ 0.90";
        val.appendChild(sub);
      }
      row.appendChild(who);
      row.appendChild(mid);
      row.appendChild(val);
      host.appendChild(row);
    });
    const setName = split === "main" ? "Main · 24,249 positions" : "Holdout · 7,738 positions";
    $("#chart-caption").textContent = setName + " · " + METRIC_LABEL[metric] + " · lower is better. Bars share one scale.";
  }

  $$("#metric-modes button").forEach((btn) => {
    btn.addEventListener("click", () => {
      metric = btn.dataset.metric;
      $$("#metric-modes button").forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      renderChart();
    });
  });
  $$("#split-modes button").forEach((btn) => {
    btn.addEventListener("click", () => {
      split = btn.dataset.split;
      $$("#split-modes button").forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      renderChart();
    });
  });
  renderChart();

  const SCENES = [
    {
      id: "f3",
      title: "FROST3",
      shard: "17.18 GB shard",
      context: "262,144-token KV",
      peak: 22377,
      free: 1745,
      freeLabel: "~1,745 MB free",
      ok: true,
      detail: "Peak 22,377 MB against ~24,122 MB usable. The same profile also fits 229,376 tokens of FP16 KV at a 24,169 MB peak. The notes redact the KV format name on this row; the stack text calls the active cache INT8."
    },
    {
      id: "f35",
      title: "FROST3.5",
      shard: "18.28 GB shard",
      context: "262,144-token KV",
      peak: 23553,
      free: 569,
      freeLabel: "~569 MB free at 261,888 tokens",
      ok: true,
      detail: "Clears the 512 MB floor by a slim margin. After reading 261,888 tokens it still decodes at 189.6 tok/s (224–238 tok/s on shorter prompts). A 21K-token workload showed ~1,052 MB free and 19.6 GB of host RAM."
    },
    {
      id: "f4bad",
      title: "FROST4 · KV kept in VRAM",
      shard: "20.46 GB shard",
      context: "131,072-token KV",
      peak: 24285,
      free: 304,
      freeLabel: "~304 MB free",
      ok: false,
      detail: "Reported peak is 24,285 MB, and the free-memory reading is ~304 MB — under the 512 MB floor. Peak, usable (~24,122 MB), and free are the notes' own measurements; free is not a clean subtraction from the peak."
    },
    {
      id: "f4ok",
      title: "FROST4 · KV streamed",
      shard: "20.46 GB shard",
      context: "262,144-token window",
      peak: null,
      free: 756,
      freeLabel: "~756 MB free at --kv-resident 65536",
      ok: true,
      detail: "All 10,240 experts stay on the GPU. Older KV pages move between a ~990 MB hot VRAM window and 2.58 GB of cudaHostAlloc pinned host RAM (--kv-resident 65536 or 98304, --vram-reserve-mib 512). Host RAM is 23.3 GB. Decode holds 195.6–226.8 tok/s, prefill 5,012–5,676 tok/s."
    }
  ];

  function axisPos(mb) {
    return ((mb - 21000) / 4000) * 100;
  }

  function renderScene(id) {
    const scene = SCENES.find((s) => s.id === id);
    $("#scene-title").textContent = scene.title;
    $("#scene-sub").textContent = scene.shard + " · " + scene.context;
    $("#scene-detail").textContent = scene.detail;
    $("#scene-flag").textContent = scene.ok ? "Clears the 512 MB floor" : "Fails the 512 MB floor";
    $("#scene-flag").className = scene.ok ? "safe" : "bad";
    $$("#scene-modes button").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.scene === id ? "true" : "false");
    });

    const axis = $("#axis-wrap");
    if (scene.peak == null) {
      axis.hidden = true;
    } else {
      axis.hidden = false;
      const peak = $("#peak");
      peak.style.width = Math.max(0, Math.min(100, axisPos(scene.peak))) + "%";
      peak.classList.toggle("bad", !scene.ok);
      $("#peak-read").textContent = "Reported peak " + scene.peak.toLocaleString("en-US") + " MB · axis is 21,000–25,000 MB, the top of the card.";
    }
    const freeFill = $("#free-fill");
    freeFill.style.width = Math.max(0, Math.min(100, (scene.free / 2000) * 100)) + "%";
    freeFill.className = "hbar " + (scene.ok ? "" : "rose");
    $("#free-read").textContent = scene.freeLabel + " · scale 0–2,000 MB free · amber tick is 512 MB.";
  }

  $$("#axis .mark").forEach((mark) => {
    mark.style.left = axisPos(Number(mark.dataset.mb)) + "%";
  });
  $("#floor-tick").style.left = (512 / 2000) * 100 + "%";
  $$("#scene-modes button").forEach((btn) => {
    btn.addEventListener("click", () => renderScene(btn.dataset.scene));
  });
  renderScene("f35");

  const archSteps = $$("#archive li");
  let arch = 0;
  let archTimer = null;
  function showArch(i) {
    arch = i;
    archSteps.forEach((li, n) => li.classList.toggle("on", n === i));
  }
  function stopArch() {
    if (archTimer) clearInterval(archTimer);
    archTimer = null;
  }
  function startArch() {
    stopArch();
    if (reduce || $("#archive-play").getAttribute("aria-pressed") !== "true") return;
    archTimer = setInterval(() => showArch((arch + 1) % archSteps.length), 2400);
  }
  $("#archive-play").addEventListener("click", () => {
    const btn = $("#archive-play");
    const on = btn.getAttribute("aria-pressed") !== "true";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.textContent = on ? "Playing the park / restore" : "Paused";
    if (on) startArch();
    else stopArch();
  });
  $("#archive-step").addEventListener("click", () => showArch((arch + 1) % archSteps.length));
  if (reduce) {
    const archBtn = $("#archive-play");
    archBtn.setAttribute("aria-pressed", "false");
    archBtn.textContent = "Paused";
  }
  whenVisible($("#archive"), () => startArch(), () => stopArch());
  showArch(0);

  $$("#bus-modes button").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("#bus").dataset.mode = btn.dataset.bus;
      $$("#bus-modes button").forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      $("#bus-caption").textContent = btn.dataset.bus === "plain"
        ? "Plain decode: one token, one read of the ~3B active weights. Bandwidth caps this around 172–181 tok/s and the Tensor Cores wait."
        : "DFlash-2: the drafter proposes a short block and the 35B model checks the whole block in one forward pass, so those weights are read once for the block. The lit tokens are a picture of that idea — the notes do not publish a DFlash acceptance length. The measured speeds are the bars underneath.";
    });
  });

  const trapBtn = $("#trap-btn");
  trapBtn.addEventListener("click", () => {
    const on = trapBtn.getAttribute("aria-pressed") !== "true";
    trapBtn.setAttribute("aria-pressed", on ? "true" : "false");
    $("#trap").classList.toggle("is-serial", on);
    trapBtn.textContent = on ? "Restore pure sampling" : "Set top_p = 0.95";
  });

  const MODES = [
    {
      name: "p1 · PASTree-16",
      sub: "fast-prefill off · drafting on",
      free: 5260,
      fail: false,
      prefill: 1381,
      n: {
        4: { wall: 4.62, ttft: 3.59, agg: 166.3, winNote: false },
        8: { wall: 9.16, ttft: 7.88, agg: 167.7 },
        16: { wall: 18.38, ttft: 16.65, agg: 167.2, aside: "T=0.2 wall 19.25 s" }
      }
    },
    {
      name: "p8 · fast-prefill on",
      sub: "paged batch · drafting off",
      free: 1328,
      fail: false,
      prefill: 2601,
      n: {
        4: { wall: 5.61, ttft: 1.05, agg: 137.0 },
        8: { wall: 7.08, ttft: 2.09, agg: 216.8 },
        16: { wall: 13.89, ttft: 8.88, agg: 221.1 }
      }
    },
    {
      name: "p16 · fast-prefill off",
      sub: "paged batch · drafting off",
      free: 7334,
      fail: false,
      prefill: 1551,
      n: {
        4: { wall: 6.15, ttft: 1.59, agg: 124.9 },
        8: { wall: 8.17, ttft: 3.18, agg: 188.0 },
        16: { wall: 12.17, ttft: 6.40, agg: 252.5 }
      }
    },
    {
      name: "p16 · fast-prefill on",
      sub: "paged batch · drafting off",
      free: 1322,
      fail: false,
      prefill: 2581,
      n: {
        4: { wall: 5.62, ttft: 1.06, agg: 136.7 },
        8: { wall: 7.10, ttft: 2.11, agg: 216.4 },
        16: { wall: 10.04, ttft: 4.27, agg: 306.1, aside: "T=0.2: 10.25 s · 299.7 tok/s" }
      }
    },
    {
      name: "p1 · PASTree + fast-prefill",
      sub: "drafter buffers still loaded",
      free: 290,
      fail: true,
      prefill: 1950,
      n: {
        4: { wall: 4.68, ttft: 3.45, agg: 164.2 },
        8: { wall: 8.65, ttft: 7.29, agg: 177.6 },
        16: { wall: 17.19, ttft: 15.63, agg: 178.7 }
      }
    }
  ];

  let concurrency = 8;

  function renderCross() {
    let best = null;
    MODES.forEach((mode) => {
      if (mode.fail) return;
      if (!best || mode.n[concurrency].wall < best.n[concurrency].wall) best = mode;
    });
    const host = $("#cross-rows");
    host.replaceChildren();
    MODES.forEach((mode) => {
      const sample = mode.n[concurrency];
      const win = mode === best;
      const row = document.createElement("div");
      row.className = "crow" + (mode.fail ? " fail" : win ? " win" : "");
      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = mode.name;
      if (win) {
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = "fastest safe";
        title.appendChild(tag);
      }
      if (mode.fail) {
        const tag = document.createElement("span");
        tag.className = "tag warn";
        tag.textContent = "floor fail";
        title.appendChild(tag);
      }
      const sub = document.createElement("div");
      sub.className = "fine";
      sub.textContent = mode.sub;
      left.appendChild(title);
      left.appendChild(sub);

      const mid = document.createElement("div");
      const track = document.createElement("div");
      track.className = "track";
      const fill = document.createElement("span");
      fill.className = "hbar " + (mode.fail ? "rose" : win ? "" : "copper");
      fill.style.width = (sample.wall / 20) * 100 + "%";
      track.appendChild(fill);
      const meta = document.createElement("div");
      meta.className = "mono fine";
      meta.textContent = sample.wall.toFixed(2) + " s wall · TTFT p95 " + sample.ttft.toFixed(2) + " s";
      mid.appendChild(track);
      mid.appendChild(meta);
      if (sample.aside) {
        const aside = document.createElement("div");
        aside.className = "fine";
        aside.textContent = sample.aside;
        mid.appendChild(aside);
      }

      const right = document.createElement("div");
      right.className = "right";
      const agg = document.createElement("div");
      agg.className = "mono";
      agg.textContent = sample.agg.toFixed(1) + " tok/s";
      const free = document.createElement("div");
      free.className = mode.fail ? "bad" : "safe";
      free.textContent = mode.free.toLocaleString("en-US") + " MB free";
      const pre = document.createElement("div");
      pre.className = "fine";
      pre.textContent = "delta prefill " + mode.prefill.toLocaleString("en-US") + " tok/s";
      right.appendChild(agg);
      right.appendChild(free);
      right.appendChild(pre);

      row.appendChild(left);
      row.appendChild(mid);
      row.appendChild(right);
      host.appendChild(row);
    });
    $("#cross-caption").textContent = "N = " + concurrency + " requests. Wall-clock bars share a 0–20 s scale. “Fastest safe” ignores the row that leaves only 290 MB free.";
  }

  $$("#n-modes button").forEach((btn) => {
    btn.addEventListener("click", () => {
      concurrency = Number(btn.dataset.n);
      $$("#n-modes button").forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      renderCross();
    });
  });
  renderCross();

  const fan = $("#fan");
  for (let i = 0; i < 16; i++) {
    const cell = document.createElement("i");
    cell.style.setProperty("--i", String(i));
    fan.appendChild(cell);
  }
})();
