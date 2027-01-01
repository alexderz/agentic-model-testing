(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* -----------------------------------------------------------
     Header scroll state + mobile jump select
     ----------------------------------------------------------- */
  const header = document.getElementById("siteHeader");
  const navLinks = Array.from(document.querySelectorAll(".desktop-nav a"));
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  const mobileSelect = document.getElementById("mobileSectionSelect");

  function updateHeader() {
    header.classList.toggle("is-scrolled", window.scrollY > 14);
    const offset = window.scrollY + 130;
    let activeId = "#top";
    for (const sec of sections) {
      if (sec.offsetTop <= offset) activeId = "#" + sec.id;
    }
    for (const a of navLinks) {
      a.classList.toggle("is-active", a.getAttribute("href") === activeId);
    }
    if (mobileSelect && mobileSelect.value !== activeId) {
      mobileSelect.value = activeId;
    }
  }
  window.addEventListener("scroll", updateHeader, { passive: true });
  updateHeader();

  mobileSelect.addEventListener("change", () => {
    const target = document.querySelector(mobileSelect.value);
    if (target) target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
  });

  /* -----------------------------------------------------------
     HERO STAGE: Interactive RTX 3090 Workshop Overview
     ----------------------------------------------------------- */
  const heroExpertsGroup = document.getElementById("heroExpertsGroup");
  const heroPacketTrack = document.getElementById("heroPacketTrack");
  const heroStatus = document.getElementById("heroStatus");
  const heroLaneBox = document.getElementById("heroLaneBox");
  const heroLaneTitle = document.getElementById("heroLaneTitle");
  const heroLaneSub = document.getElementById("heroLaneSub");
  const heroGuessSub = document.getElementById("heroGuessSub");
  const heroSpeedBig = document.getElementById("heroSpeedBig");
  const heroKvSub = document.getElementById("heroKvSub");
  const heroFreeSub = document.getElementById("heroFreeSub");
  const heroSsdBox = document.getElementById("heroSsdBox");
  const heroSsdTitle = document.getElementById("heroSsdTitle");
  const heroSsdSub = document.getElementById("heroSsdSub");
  const heroSsdFoot = document.getElementById("heroSsdFoot");

  const SVG_NS = "http://www.w3.org/2000/svg";
  const expertDots = [];
  const activeDotIndices = new Set([5, 19, 34, 47, 61, 74]);

  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 14; col++) {
      const idx = row * 14 + col;
      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", String(62 + col * 15.5));
      rect.setAttribute("y", String(136 + row * 21));
      rect.setAttribute("width", "11");
      rect.setAttribute("height", "14");
      rect.setAttribute("rx", "3");
      rect.setAttribute("fill", activeDotIndices.has(idx) ? "#6EE7D8" : "#274D86");
      heroExpertsGroup.appendChild(rect);
      expertDots.push(rect);
    }
  }

  let heroMode = "tundra";
  let packetOffset = 0;
  let heroTick = 0;

  function renderHeroPackets() {
    heroPacketTrack.innerHTML = "";
    const count = heroMode === "tundra" ? 6 : 2;
    const fill = heroMode === "tundra" ? "#6EE7D8" : "#FF8A8F";
    const width = heroMode === "tundra" ? 34 : 62;
    for (let i = 0; i < count; i++) {
      const x = 336 + ((packetOffset + i * (300 / count)) % 282);
      const r = document.createElementNS(SVG_NS, "rect");
      r.setAttribute("x", x.toFixed(1));
      r.setAttribute("y", "142");
      r.setAttribute("width", String(width));
      r.setAttribute("height", "16");
      r.setAttribute("rx", "4");
      r.setAttribute("fill", fill);
      heroPacketTrack.appendChild(r);
    }
  }

  function applyHeroMode(mode) {
    heroMode = mode;
    if (mode === "tundra") {
      heroStatus.classList.remove("is-slow");
      heroStatus.innerHTML = "Tundra mode: <strong>238 words/sec</strong>, 262,144-word memory, zero disk spills";
      heroLaneBox.setAttribute("stroke", "#28A99A");
      heroLaneTitle.textContent = "Turbo INT8 Calculator Lane (0 spills)";
      heroLaneTitle.setAttribute("fill", "#76F0E0");
      heroLaneSub.textContent = "FROST codebooks slide straight in";
      heroGuessSub.textContent = "Checks blocks at once";
      heroSpeedBig.textContent = "238 tok/s";
      heroSpeedBig.setAttribute("fill", "#6EE7D8");
      heroKvSub.textContent = "262,144 words fit";
      heroFreeSub.textContent = "569 MB free floor";
      heroFreeSub.setAttribute("fill", "#6EE7D8");
      heroSsdBox.setAttribute("fill", "#E8F2FA");
      heroSsdBox.setAttribute("stroke", "#0A7A6D");
      heroSsdTitle.setAttribute("fill", "#0A7A6D");
      heroSsdSub.textContent = "Door locked tight: 0 disk spills";
      heroSsdFoot.textContent = "Pinned RAM handles swaps";
      heroSsdFoot.setAttribute("fill", "#0A7A6D");
    } else {
      heroStatus.classList.add("is-slow");
      heroStatus.innerHTML = "Old messy way: <strong>~172 words/sec</strong>, bulky FP16 unpack detour, disk spills";
      heroLaneBox.setAttribute("stroke", "#E05A60");
      heroLaneTitle.textContent = "Slow FP16 Unpack Detour (Risk of spills)";
      heroLaneTitle.setAttribute("fill", "#FF9A9E");
      heroLaneSub.textContent = "Unpacks weights into registers, ignores INT8";
      heroGuessSub.textContent = "1 word per memory trip";
      heroSpeedBig.textContent = "172 tok/s";
      heroSpeedBig.setAttribute("fill", "#FF9A9E");
      heroKvSub.textContent = "Tighter memory squeeze";
      heroFreeSub.textContent = "Risks OOM or SSD spill";
      heroFreeSub.setAttribute("fill", "#FF9A9E");
      heroSsdBox.setAttribute("fill", "#FCE0E1");
      heroSsdBox.setAttribute("stroke", "#C62E36");
      heroSsdTitle.setAttribute("fill", "#C62E36");
      heroSsdSub.textContent = "Overflow chats spill to slow SSD!";
      heroSsdFoot.textContent = "Storage stalls + flash wear";
      heroSsdFoot.setAttribute("fill", "#C62E36");
    }
    renderHeroPackets();
  }

  document.querySelectorAll('input[name="heroMode"]').forEach((el) => {
    el.addEventListener("change", () => applyHeroMode(el.value));
  });
  applyHeroMode("tundra");

  if (!prefersReducedMotion) {
    window.setInterval(() => {
      heroTick++;
      packetOffset = (packetOffset + (heroMode === "tundra" ? 11 : 4)) % 282;
      renderHeroPackets();
      if (heroTick % 8 === 0) {
        const prev = Array.from(activeDotIndices);
        prev.forEach((i) => expertDots[i].setAttribute("fill", "#274D86"));
        activeDotIndices.clear();
        for (let k = 0; k < 6; k++) {
          const next = (heroTick * 7 + k * 13) % expertDots.length;
          activeDotIndices.add(next);
          expertDots[next].setAttribute("fill", heroMode === "tundra" ? "#6EE7D8" : "#F6B951");
        }
      }
    }, 110);
  }

  /* -----------------------------------------------------------
     TOY 1: FROST Block Builder & Asymmetric Expert Wobble
     ----------------------------------------------------------- */
  const FROST_SPECS = {
    frost35: {
      heading: "FROST3.5 mixes 60-byte and 74-byte blocks (~4.04 bits per weight)",
      sub: "Gate & up use FROST3 (60 B). Down uses FROST4 (74 B). Click any block piece below to inspect.",
      calc: "Native K32 INT8",
      calcClass: "is-ok",
      regs: "64 or fewer (0 spills)",
      regsClass: "is-ok",
      reuse: "2x across 16 rows",
      parts: [
        {
          id: "scale",
          cls: "byte-scale",
          flex: 12,
          label: "2 B scale",
          title: "2-byte FP16 scale sticker (with secret sign bit)",
          desc: "Every 128-weight block has one 2-byte FP16 scale. Its plus or minus sign doubles as a 1-bit switch between two learned codebook banks (Bank 0 or Bank 1)."
        },
        {
          id: "index",
          cls: "byte-index",
          flex: 24,
          label: "10 B / 8 B group IDs",
          title: "16 mini-group codebook table IDs",
          desc: "The 128 weights split into 16 groups of 8. Gate & up store 16 x 5-bit IDs (10 B); down stores 16 x 4-bit IDs (8 B)."
        },
        {
          id: "weights",
          cls: "byte-weights",
          flex: 64,
          label: "48 B (3-bit) or 64 B (4-bit) weights",
          title: "128 compact weights decoded in shared memory",
          desc: "Gate & up use 3-bit codebook lookups (48 B); down uses signed 4-bit values (64 B). Average cost rises only ~0.29 bpw while cutting errors sharply."
        }
      ]
    },
    frost3: {
      heading: "FROST3 (GGUF type 160): 60 bytes per 128 weights = 3.75 bpw",
      sub: "Smallest FROST block (17.18 GB main shard). Click any colored segment to see the exact byte math.",
      calc: "Native K32 INT8",
      calcClass: "is-ok",
      regs: "64 or fewer (0 spills)",
      regsClass: "is-ok",
      reuse: "2x across 16 rows",
      parts: [
        {
          id: "scale",
          cls: "byte-scale",
          flex: 10,
          label: "2 B",
          title: "2 bytes: FP16 block scale + 1-bit bank switch",
          desc: "Sign bit selects learned codebook bank 0 or 1 from tundra.frost.* metadata. 2 + 10 + 48 = 60 bytes total."
        },
        {
          id: "index",
          cls: "byte-index",
          flex: 22,
          label: "10 B (16 x 5-bit)",
          title: "10 bytes: 16 groups x 5-bit codebook table index",
          desc: "16 x 5 / 8 = 10 bytes. Each group of 8 weights picks the best matching mini-table from the chosen bank."
        },
        {
          id: "weights",
          cls: "byte-weights",
          flex: 68,
          label: "48 B (128 x 3-bit lookups)",
          title: "48 bytes: 128 weights x 3-bit codebook lookup",
          desc: "128 x 3 / 8 = 48 bytes. 60 bytes x 8 / 128 = 3.75 bits per weight, fitting 262K INT8 KV with 1,745 MB free!"
        }
      ]
    },
    frost4: {
      heading: "FROST4 (GGUF type 161): 74 bytes per 128 weights = 4.625 bpw",
      sub: "Highest-precision FROST block (20.46 GB main shard). Cuts confident flips 25% below UD-IQ4_XS.",
      calc: "Native K32 INT8",
      calcClass: "is-ok",
      regs: "64 or fewer (0 spills)",
      regsClass: "is-ok",
      reuse: "2x across 16 rows",
      parts: [
        {
          id: "scale",
          cls: "byte-scale",
          flex: 10,
          label: "2 B",
          title: "2 bytes: FP16 block scale + 1-bit bank switch",
          desc: "Same clever sign-bit selector between codebook bank 0 and bank 1. 2 + 8 + 64 = 74 bytes total."
        },
        {
          id: "index",
          cls: "byte-index",
          flex: 18,
          label: "8 B (16 x 4-bit)",
          title: "8 bytes: 16 groups x 4-bit codebook table index",
          desc: "16 x 4 / 8 = 8 bytes. Selects a tuned codebook table for each 8-weight mini-group."
        },
        {
          id: "weights",
          cls: "byte-weights",
          flex: 72,
          label: "64 B (128 x signed 4-bit)",
          title: "64 bytes: 128 weights x signed 4-bit values",
          desc: "128 x 4 / 8 = 64 bytes. 74 x 8 / 128 = 4.625 bits per weight with zero 90%-sure holdout flips."
        }
      ]
    },
    gguf: {
      heading: "Traditional 4-bit GGUF: unpacks into bulky FP16 inside registers",
      sub: "Built to shrink files on disk, not to feed Ampere's integer Tensor Cores directly.",
      calc: "FP16 detour (INT8 idle)",
      calcClass: "is-danger",
      regs: "Risk >64 (spills / drops warps)",
      regsClass: "is-danger",
      reuse: "Inflates before math",
      parts: [
        {
          id: "detour1",
          cls: "byte-detour",
          flex: 42,
          label: "Unpack & dequantize to FP16",
          title: "Extra register & math detour on every inner loop",
          desc: "Converting packed low-bit weights into 16-bit floats inside registers eats scarce register slots and risks spilling to slow local memory."
        },
        {
          id: "detour2",
          cls: "byte-index",
          flex: 58,
          label: "Feeds FP16 math (Ampere INT8 unused)",
          title: "Leaves Ampere's faster INT8 Tensor Core pipeline sitting idle",
          desc: "Inflated intermediate tiles also limit weight reuse across prompt rows during prefill."
        }
      ]
    }
  };

  const byteStrip = document.getElementById("byteStrip");
  const frostBlockHeading = document.getElementById("frostBlockHeading");
  const frostBlockSub = document.getElementById("frostBlockSub");
  const bytePartTitle = document.getElementById("bytePartTitle");
  const bytePartDesc = document.getElementById("bytePartDesc");
  const frostCalcLane = document.getElementById("frostCalcLane");
  const frostRegs = document.getElementById("frostRegs");
  const frostReuse = document.getElementById("frostReuse");
  const bankSwitch = document.getElementById("bankSwitch");
  const bankLabel = document.getElementById("bankLabel");

  let currentFrost = "frost35";
  let selectedPartIdx = 0;

  function renderFrost(mode) {
    currentFrost = mode;
    const spec = FROST_SPECS[mode];
    selectedPartIdx = 0;
    frostBlockHeading.textContent = spec.heading;
    frostBlockSub.textContent = spec.sub;
    frostCalcLane.textContent = spec.calc;
    frostCalcLane.className = spec.calcClass;
    frostRegs.textContent = spec.regs;
    frostRegs.className = spec.regsClass;
    frostReuse.textContent = spec.reuse;
    bankSwitch.style.display = mode === "gguf" ? "none" : "inline-flex";

    byteStrip.innerHTML = "";
    spec.parts.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "byte-part " + p.cls + (idx === 0 ? " is-selected" : "");
      btn.style.flex = String(p.flex);
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        selectedPartIdx = idx;
        Array.from(byteStrip.children).forEach((c, ci) => c.classList.toggle("is-selected", ci === idx));
        bytePartTitle.textContent = p.title;
        bytePartDesc.textContent = p.desc;
      });
      byteStrip.appendChild(btn);
    });
    bytePartTitle.textContent = spec.parts[0].title;
    bytePartDesc.textContent = spec.parts[0].desc;
  }

  document.querySelectorAll('input[name="frostMode"]').forEach((el) => {
    el.addEventListener("change", () => renderFrost(el.value));
  });

  bankSwitch.addEventListener("click", () => {
    const isBank1 = bankSwitch.getAttribute("aria-checked") === "true";
    bankSwitch.setAttribute("aria-checked", String(!isBank1));
    bankLabel.textContent = !isBank1 ? "Sign - : Recipe Bank 1" : "Sign + : Recipe Bank 0";
  });
  renderFrost("frost35");

  // Asymmetric Wobble Visualizer
  const wobbleWave = document.getElementById("wobbleWave");
  const wobbleLabel = document.getElementById("wobbleLabel");
  const wobbleExplain = document.getElementById("wobbleExplain");
  const downReturn = document.getElementById("downReturn");

  function renderWobble(spot) {
    if (spot === "gate") {
      wobbleWave.setAttribute("d", "M116 140 q12 -12 24 0 t24 0 t24 0");
      wobbleWave.setAttribute("stroke", "#0A7A6D");
      downReturn.setAttribute("stroke", "#B85C00");
      wobbleLabel.textContent = "Wobble stays trapped inside this helper's room";
      wobbleExplain.textContent = "Errors in gate and up stay inside the expert's nonlinear activation, so compact 3.75-bit FROST3 works great there.";
    } else {
      wobbleWave.setAttribute("d", "M120 32 q14 -16 28 0 t28 0 t28 0 t28 0 t28 0 t28 0 t28 0 t28 0 t28 0");
      wobbleWave.setAttribute("stroke", "#C62E36");
      downReturn.setAttribute("stroke", "#C62E36");
      wobbleLabel.textContent = "Noisy down exit ripples down every later layer!";
      wobbleExplain.textContent = "Because down adds straight into the main residual highway, FROST3.5 gives down 4.625-bit FROST4 (+0.875 bpw on down, only ~0.29 bpw overall).";
    }
  }

  document.querySelectorAll('input[name="wobbleSpot"]').forEach((el) => {
    el.addEventListener("change", () => renderWobble(el.value));
  });
  renderWobble("gate");

  /* -----------------------------------------------------------
     TOY 2: Fidelity vs Bit Budget
     ----------------------------------------------------------- */
  const FIDELITY_DATA = [
    {
      id: "frost4",
      name: "FROST4",
      size: "20.46 GB",
      cls: "is-frost",
      main: { flips: 94, hi: "9", cvar: "0.4259", tv: "0.03309" },
      holdout: { flips: 17, hi: "0 (perfect!)", cvar: "0.3968", tv: "0.03101" },
      story: "FROST4 cuts confident token flips by 25% vs UD-IQ4_XS (94 vs 125 main, 17 vs 22 holdout) and makes zero 90%-sure mistakes on the surprise holdout test."
    },
    {
      id: "udiq4",
      name: "UD-IQ4_XS",
      size: "19.11 GB",
      cls: "is-baseline",
      main: { flips: 125, hi: "12", cvar: "0.4761", tv: "0.03637" },
      holdout: { flips: 22, hi: "2", cvar: "0.4455", tv: "0.03342" },
      story: "A strong conventional 4-bit GGUF baseline. It still flips 33% more confident tokens than FROST4 and is 0.83 GB too big for all-VRAM 262K on a 24 GB card."
    },
    {
      id: "frost35",
      name: "FROST3.5",
      size: "18.28 GB",
      cls: "is-sweet",
      main: { flips: 162, hi: "11", cvar: "0.4973", tv: "Sweet spot" },
      holdout: { flips: 31, hi: "3", cvar: "0.4878", tv: "Sweet spot" },
      story: "The practical sweet spot! Cuts confident flips 35% vs IQ3_S (162 vs 248) and 47% vs IQ3_XXS (162 vs 305), while saving 0.83 GB under UD-IQ4_XS to unlock 262K all-VRAM."
    },
    {
      id: "frost3",
      name: "FROST3",
      size: "17.18 GB",
      cls: "is-frost",
      main: { flips: 194, hi: "17", cvar: "0.5535", tv: "Compact" },
      holdout: { flips: 39, hi: "4", cvar: "0.5127", tv: "Compact" },
      story: "Ultra-compact 3.75-bit recipe. Beats conventional 3-bit IQ3_S (248 flips) easily while leaving 1,745 MB of free VRAM even with a 262K notebook."
    },
    {
      id: "iq3s",
      name: "IQ3_S",
      size: "3-bit GGUF",
      cls: "is-weak",
      main: { flips: 248, hi: "Conventional", cvar: "Higher tail", tv: "Baseline" },
      holdout: null,
      story: "Conventional 3-bit baseline suffers 248 confident main flips, showing how learned codebooks plus asymmetric down precision dramatically reduce drift."
    },
    {
      id: "iq3xxs",
      name: "IQ3_XXS",
      size: "3-bit GGUF",
      cls: "is-weak",
      main: { flips: 305, hi: "Conventional", cvar: "Highest tail", tv: "Baseline" },
      holdout: null,
      story: "Naive extra-small 3-bit GGUF reaches 305 strong flips on the main evaluation, nearly double FROST3.5's 162 flips."
    }
  ];

  const fidelityBars = document.getElementById("fidelityBars");
  const spotTitle = document.getElementById("spotTitle");
  const spotMetric = document.getElementById("spotMetric");
  const spotStory = document.getElementById("spotStory");
  const spotHighConf = document.getElementById("spotHighConf");
  const spotCvar = document.getElementById("spotCvar");
  const spotTv = document.getElementById("spotTv");
  const spotSize = document.getElementById("spotSize");

  let evalSplit = "main";
  let selectedModelId = "frost4";

  function renderFidelity() {
    const items = FIDELITY_DATA.filter((d) => d[evalSplit] !== null);
    if (!items.some((d) => d.id === selectedModelId)) {
      selectedModelId = items[0].id;
    }
    const maxFlips = Math.max(...items.map((d) => d[evalSplit].flips));

    fidelityBars.innerHTML = "";
    items.forEach((item) => {
      const m = item[evalSplit];
      const pct = Math.max(12, Math.round((m.flips / maxFlips) * 100));
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bar-row" + (item.id === selectedModelId ? " is-selected" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", String(item.id === selectedModelId));
      btn.innerHTML = `
        <span class="bar-label">${item.name}<span class="bar-sub">${item.size}</span></span>
        <span class="bar-track"><span class="bar-fill ${item.cls}" style="width: ${pct}%; display: block;"></span></span>
        <span class="bar-val">${m.flips} flips</span>
      `;
      btn.addEventListener("click", () => {
        selectedModelId = item.id;
        renderFidelity();
      });
      fidelityBars.appendChild(btn);
    });

    const cur = items.find((d) => d.id === selectedModelId);
    const cm = cur[evalSplit];
    spotTitle.textContent = `${cur.name} (${cur.size})`;
    spotMetric.textContent = `${cm.flips} confident slip-ups`;
    spotStory.textContent = cur.story;
    spotHighConf.textContent = cm.hi;
    spotCvar.textContent = cm.cvar;
    spotTv.textContent = cm.tv;
    spotSize.textContent = cur.size;
  }

  document.querySelectorAll('input[name="evalSplit"]').forEach((el) => {
    el.addEventListener("change", () => {
      evalSplit = el.value;
      renderFidelity();
    });
  });
  renderFidelity();

  /* -----------------------------------------------------------
     TOY 3: 24 GB VRAM Backpack & Pinned RAM Coat Check
     ----------------------------------------------------------- */
  const PACK_PRESETS = {
    frost35: {
      title: "FROST3.5 fits the full 262,144-word notebook right on the GPU",
      sub: "Peak GPU memory: 23,553 MB out of 24,122 MB usable. Red line marks the 512 MB safety floor.",
      wPct: 76,
      wLabel: "18.28 GB helpers",
      kvPct: 19.5,
      kvLabel: "262K INT8 KV",
      dPct: 2.1,
      banner: "Safe! ~569 MB free at 261,888 words (~1,052 MB free at 21K) and generates at 189.6 tok/s after full prefill.",
      danger: false,
      context: "262,144 words",
      hostRam: "19.6 GB host RAM",
      speed: "189.6 to 238 tok/s"
    },
    frost3: {
      title: "FROST3 packs 262,144 words with huge breathing room",
      sub: "Peak GPU memory: 22,377 MB out of 24,122 MB usable. Even fits 229,376 words in FP16 KV (24,169 MB).",
      wPct: 71.2,
      wLabel: "17.18 GB helpers",
      kvPct: 19.4,
      kvLabel: "262K INT8 KV",
      dPct: 2.1,
      banner: "Super comfy! ~1,745 MB free VRAM headroom with all 10,240 experts + DFlash-2 + CPU vision.",
      danger: false,
      context: "262,144 words",
      hostRam: "10.73 GB N-gram RAM",
      speed: "224+ tok/s"
    },
    frost4naive: {
      title: "FROST4 naive all-VRAM (131K): hits the breathing-room alarm!",
      sub: "Peak GPU memory: 24,285 MB. Leaves only ~304 MB free and cannot pass the 512 MB safety floor.",
      wPct: 84.8,
      wLabel: "20.46 GB helpers",
      kvPct: 13.5,
      kvLabel: "131K KV",
      dPct: 1.7,
      banner: "Oops! Only ~304 MB free (below the 512 MB floor). Risk of out-of-memory crash during big prompts!",
      danger: true,
      context: "Stuck at 131,072",
      hostRam: "No KV streaming",
      speed: "Fails safety floor"
    },
    frost4stream: {
      title: "FROST4 + Streamed Notebook unlocks 262,144 words safely!",
      sub: "Keeps ALL 10,240 experts on GPU, holds a ~990 MB hot KV window (--kv-resident 65536), streams older pages in 2.58 GB pinned RAM.",
      wPct: 84.8,
      wLabel: "20.46 GB helpers",
      kvPct: 9.8,
      kvLabel: "990 MB hot KV",
      dPct: 2.2,
      banner: "Safe! ~756 MB free VRAM above the 512 MB floor, full 262K window, 195.6 to 226.8 tok/s (5,012 to 5,676 tok/s prefill)!",
      danger: false,
      context: "262,144 words",
      hostRam: "23.3 GB (2.58 GB KV)",
      speed: "195.6 to 226.8 tok/s"
    }
  };

  const packTitle = document.getElementById("packTitle");
  const packSub = document.getElementById("packSub");
  const vramWeights = document.getElementById("vramWeights");
  const vramKv = document.getElementById("vramKv");
  const vramDraft = document.getElementById("vramDraft");
  const packBanner = document.getElementById("packBanner");
  const packContext = document.getElementById("packContext");
  const packHostRam = document.getElementById("packHostRam");
  const packSpeed = document.getElementById("packSpeed");

  function renderPack(key) {
    const p = PACK_PRESETS[key];
    packTitle.textContent = p.title;
    packSub.textContent = p.sub;
    vramWeights.style.width = p.wPct + "%";
    vramWeights.textContent = p.wLabel;
    vramKv.style.width = p.kvPct + "%";
    vramKv.textContent = p.kvLabel;
    vramDraft.style.width = p.dPct + "%";
    packBanner.textContent = p.banner;
    packBanner.classList.toggle("is-danger", p.danger);
    packContext.textContent = p.context;
    packHostRam.textContent = p.hostRam;
    packSpeed.textContent = p.speed;
    packSpeed.className = p.danger ? "is-danger" : "is-ok";
  }

  document.querySelectorAll('input[name="packPreset"]').forEach((el) => {
    el.addEventListener("change", () => renderPack(el.value));
  });
  renderPack("frost35");

  // Pinned RAM Coat Check Animation
  const archiveBtn = document.getElementById("archiveBtn");
  const archivePacket = document.getElementById("archivePacket");
  const archiveLog = document.getElementById("archiveLog");
  let archiveState = "awake";

  archiveBtn.addEventListener("click", () => {
    if (archiveState === "awake") {
      archiveState = "parked";
      archivePacket.classList.remove("is-restored");
      archivePacket.classList.add("is-parked");
      archiveBtn.textContent = "Restore chat to GPU";
      archiveLog.textContent = "Parked 4,648 words (55.0 MB INT8 KV) into cudaHostAlloc pinned RAM in 60.4 ms. Zero SSD writes!";
    } else {
      archiveState = "awake";
      archivePacket.classList.remove("is-parked");
      archivePacket.classList.add("is-restored");
      archiveBtn.textContent = "Park & swap chat";
      archiveLog.textContent = "Restored in 19.3 ms total (2.50 ms PCIe DMA + 8.5 ms DFlash-2 rebuild). First word dropped from 0.909 s to 0.215 s (4.2x faster) at 265.6 tok/s!";
    }
  });

  /* -----------------------------------------------------------
     TOY 4: Speculative Guessing Tree & 4x Sampling Trap
     ----------------------------------------------------------- */
  const treeSvg = document.getElementById("treeSvg");
  const trapBox = document.getElementById("trapBox");
  const trapToggle = document.getElementById("trapToggle");
  const trapBtnText = document.getElementById("trapBtnText");
  const specHeadline = document.getElementById("specHeadline");
  const specSpeed = document.getElementById("specSpeed");
  const specExplain = document.getElementById("specExplain");
  const stepTreeBtn = document.getElementById("stepTreeBtn");
  const tokenTape = document.getElementById("tokenTape");

  let specMode = "tree";
  let filterTrapped = false;
  let treeStep = 0;

  const SAMPLE_BATCHES = [
    ["The", "frosty", "card", "flies"],
    ["at", "238", "words", "fast"],
    ["with", "zero", "disk", "spills"]
  ];

  function drawTreeSvg() {
    treeSvg.innerHTML = "";
    const effectiveMode = filterTrapped ? "trapped" : specMode;

    // Root node
    function addLine(x1, y1, x2, y2, color, width = 2.5) {
      const l = document.createElementNS(SVG_NS, "line");
      l.setAttribute("x1", String(x1));
      l.setAttribute("y1", String(y1));
      l.setAttribute("x2", String(x2));
      l.setAttribute("y2", String(y2));
      l.setAttribute("stroke", color);
      l.setAttribute("stroke-width", String(width));
      treeSvg.appendChild(l);
    }

    function addNode(cx, cy, label, fill, textFill = "#0C1D36", r = 21) {
      const g = document.createElementNS(SVG_NS, "g");
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", String(cx));
      c.setAttribute("cy", String(cy));
      c.setAttribute("r", String(r));
      c.setAttribute("fill", fill);
      g.appendChild(c);

      const t = document.createElementNS(SVG_NS, "text");
      t.setAttribute("x", String(cx));
      t.setAttribute("y", String(cy + 5));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("fill", textFill);
      t.setAttribute("font-family", "Plus Jakarta Sans, sans-serif");
      t.setAttribute("font-size", "14");
      t.setAttribute("font-weight", "800");
      t.textContent = label;
      g.appendChild(t);
      treeSvg.appendChild(g);
    }

    if (effectiveMode === "plain" || effectiveMode === "trapped") {
      const isTrap = effectiveMode === "trapped";
      addLine(75, 125, 225, 125, isTrap ? "#FF8A8F" : "#5CA2FF", 4);
      addNode(75, 125, "Prompt", "#5CA2FF", "#0C1D36", 32);
      addNode(225, 125, "+1 word", isTrap ? "#FF8A8F" : "#6EE7D8", "#0C1D36", 34);

      const note = document.createElementNS(SVG_NS, "text");
      note.setAttribute("x", "288");
      note.setAttribute("y", "118");
      note.setAttribute("fill", isTrap ? "#FF9EA2" : "#B5C9E0");
      note.setAttribute("font-family", "Plus Jakarta Sans, sans-serif");
      note.setAttribute("font-size", "14");
      note.setAttribute("font-weight", "700");
      note.textContent = isTrap
        ? "TRAP! Serial mode (tau = 1)"
        : "Hauls 3B weights for 1 word";
      treeSvg.appendChild(note);

      const note2 = document.createElementNS(SVG_NS, "text");
      note2.setAttribute("x", "288");
      note2.setAttribute("y", "142");
      note2.setAttribute("fill", "#B5C9E0");
      note2.setAttribute("font-family", "Plus Jakarta Sans, sans-serif");
      note2.setAttribute("font-size", "14");
      note2.textContent = isTrap
        ? "top_p < 1.0 broke GPU graph (~41 tok/s)"
        : "GDDR6X caps plain speed near 172 tok/s";
      treeSvg.appendChild(note2);
      return;
    }

    if (effectiveMode === "linear") {
      const words = ["Prompt", "The", "frosty", "card", "melts"];
      const xs = [68, 184, 300, 416, 532];
      for (let i = 0; i < xs.length - 1; i++) {
        addLine(xs[i], 125, xs[i + 1], 125, i < 3 ? "#6EE7D8" : "#FF8A8F", 3.5);
      }
      words.forEach((w, i) => {
        const fill = i === 0 ? "#5CA2FF" : i < 4 ? "#6EE7D8" : "#FF8A8F";
        addNode(xs[i], 125, w, fill, "#0C1D36", 30);
      });
      const cap = document.createElementNS(SVG_NS, "text");
      cap.setAttribute("x", "300");
      cap.setAttribute("y", "195");
      cap.setAttribute("text-anchor", "middle");
      cap.setAttribute("fill", "#B5C9E0");
      cap.setAttribute("font-family", "Plus Jakarta Sans, sans-serif");
      cap.setAttribute("font-size", "14");
      cap.textContent = "One chain: 3 accepted, 1 miss stops the chain (tau = 3.10)";
      treeSvg.appendChild(cap);
      return;
    }

    // PASTree-16 branching tree (16 nodes visualized across 4 depths)
    const nodes = [
      { id: 0, x: 58, y: 125, label: "Root", ok: true },
      { id: 1, x: 175, y: 74, label: "The", ok: true, p: 0 },
      { id: 2, x: 175, y: 176, label: "One", ok: false, p: 0 },
      { id: 3, x: 298, y: 46, label: "icy", ok: false, p: 1 },
      { id: 4, x: 298, y: 102, label: "frosty", ok: true, p: 1 },
      { id: 5, x: 298, y: 154, label: "big", ok: false, p: 2 },
      { id: 6, x: 298, y: 204, label: "tiny", ok: false, p: 2 },
      { id: 7, x: 422, y: 34, label: "chip", ok: false, p: 3 },
      { id: 8, x: 422, y: 80, label: "card", ok: true, p: 4 },
      { id: 9, x: 422, y: 126, label: "cube", ok: false, p: 4 },
      { id: 10, x: 422, y: 172, label: "box", ok: false, p: 5 },
      { id: 11, x: 422, y: 214, label: "cat", ok: false, p: 6 },
      { id: 12, x: 540, y: 56, label: "flies", ok: true, p: 8 },
      { id: 13, x: 540, y: 102, label: "runs", ok: false, p: 8 },
      { id: 14, x: 540, y: 148, label: "fits", ok: false, p: 9 },
      { id: 15, x: 540, y: 194, label: "hums", ok: false, p: 10 }
    ];

    nodes.forEach((n) => {
      if (n.p !== undefined) {
        const parent = nodes[n.p];
        const hot = n.ok && parent.ok;
        addLine(parent.x, parent.y, n.x, n.y, hot ? "#6EE7D8" : "#2D4F80", hot ? 3.5 : 1.8);
      }
    });

    nodes.forEach((n) => {
      const fill = n.id === 0 ? "#5CA2FF" : n.ok ? "#6EE7D8" : "#23406B";
      const tFill = n.id === 0 || n.ok ? "#0C1D36" : "#9BBCE2";
      addNode(n.x, n.y, n.label, fill, tFill, n.id === 0 ? 24 : 21);
    });
  }

  function renderSpecPanel() {
    trapBox.classList.toggle("is-trapped", filterTrapped);
    trapToggle.setAttribute("aria-checked", String(filterTrapped));
    trapBtnText.textContent = filterTrapped
      ? "TRAP ACTIVE: top_p = 0.95 turned on (fell back to slow serial mode!)"
      : "Sampling filter off (top_p = 1.0, top_k = 0: fast GPU Gumbel-max)";

    specSpeed.classList.toggle("is-trapped", filterTrapped);

    if (filterTrapped) {
      specHeadline.textContent = "4x speed cliff triggered by filtered sampling";
      specSpeed.textContent = "~41 tok/s (serial, tau = 1)";
      specExplain.textContent = "Turning on top_k > 0, top_p < 1.0, or min_p > 0 breaks Tundra's fused GPU Gumbel-max CUDA graph on the Glimmer runner, silently disabling drafting and collapsing throughput 4x.";
    } else if (specMode === "plain") {
      specHeadline.textContent = "Plain decode hits the GDDR6X bandwidth wall";
      specSpeed.textContent = "172 to 181 tok/s (tau = 1.0)";
      specExplain.textContent = "Each word streams 3 billion active weights out of memory to multiply one vector, leaving Ampere's Tensor Cores mostly waiting.";
    } else if (specMode === "linear") {
      specHeadline.textContent = "DFlash-2 guesses a short chain in one target pass";
      specSpeed.textContent = "238.2 tok/s on Qwen4 (tau = 3.10)";
      specExplain.textContent = "The 212 MB drafter lifts FROST3.5 from 176.6 to 238.2 tok/s (230.4 at T = 0.8) and FROST4 from 172.3 to 207.5 tok/s at T = 0.8, staying bit-for-bit identical at T = 0.";
    } else {
      specHeadline.textContent = "PASTree-16 checks 16 branches in one pass";
      specSpeed.textContent = "~167 tok/s aggregate (tau = 3.43)";
      specExplain.textContent = "Instead of throwing away guesses after one miss, a 16-node probability tree checks backup paths simultaneously, boosting single-slot greedy by +10.6% and post-23K decode by +39.6%.";
    }

    drawTreeSvg();
    renderTokenTape();
  }

  function renderTokenTape() {
    const batch = SAMPLE_BATCHES[treeStep % SAMPLE_BATCHES.length];
    tokenTape.innerHTML = "";
    const count = filterTrapped || specMode === "plain" ? 1 : specMode === "linear" ? 3 : 4;
    batch.forEach((word, i) => {
      const span = document.createElement("span");
      span.className = "tape-word" + (i >= count ? " is-pruned" : "");
      span.textContent = i < count ? word : word + " (wait)";
      tokenTape.appendChild(span);
    });
  }

  document.querySelectorAll('input[name="specMode"]').forEach((el) => {
    el.addEventListener("change", () => {
      specMode = el.value;
      renderSpecPanel();
    });
  });

  trapToggle.addEventListener("click", () => {
    filterTrapped = !filterTrapped;
    renderSpecPanel();
  });

  stepTreeBtn.addEventListener("click", () => {
    treeStep++;
    renderTokenTape();
  });

  renderSpecPanel();

  /* -----------------------------------------------------------
     TOY 5: Concurrency Crossover Race Simulator
     ----------------------------------------------------------- */
  const RACE_DATA = {
    "4": {
      title: "4 friends arriving at once: single-slot PASTree-16 still wins!",
      verdict: "At N = 4, speculative tree verification feeds 16 draft tokens per step whereas 4 real users only form a batch of 4. So p1 (fast-prefill OFF) finishes fastest in 4.62 s at 166.3 tok/s with 5,260 MB free.",
      winner: "p1_off",
      maxWall: 6.5,
      lanes: [
        { id: "p1_off", name: "p1 (PASTree, fast-pp OFF)", wall: 4.62, ttft: 3.59, tok: "166.3 tok/s", status: "win" },
        { id: "p8_on", name: "p8 (fast-prefill ON)", wall: 5.61, ttft: 1.05, tok: "137.0 tok/s", status: "ok" },
        { id: "p16_off", name: "p16 (fast-prefill OFF)", wall: 6.15, ttft: 1.59, tok: "124.9 tok/s", status: "ok" },
        { id: "p16_on", name: "p16 (fast-prefill ON)", wall: 5.62, ttft: 1.06, tok: "136.7 tok/s", status: "ok" },
        { id: "p1_on", name: "p1 + fast-pp ON (290 MB)", wall: 4.68, ttft: 3.45, tok: "FAIL floor", status: "fail" }
      ]
    },
    "8": {
      title: "8 friends arriving at once: paged batching overtakes tree guessing!",
      verdict: "The crossover hits between N = 4 and N = 8. Paged batching (p8 or p16 with fast-prefill ON) finishes in 7.08 s vs 9.16 s and cuts p95 first-word wait nearly 4x (7.88 s down to 2.09 s).",
      winner: "p8_on",
      maxWall: 9.5,
      lanes: [
        { id: "p1_off", name: "p1 (PASTree, fast-pp OFF)", wall: 9.16, ttft: 7.88, tok: "167.7 tok/s", status: "ok" },
        { id: "p8_on", name: "p8 (fast-prefill ON)", wall: 7.08, ttft: 2.09, tok: "216.8 tok/s", status: "win" },
        { id: "p16_off", name: "p16 (fast-prefill OFF)", wall: 8.17, ttft: 3.18, tok: "188.0 tok/s", status: "ok" },
        { id: "p16_on", name: "p16 (fast-prefill ON)", wall: 7.10, ttft: 2.11, tok: "216.4 tok/s", status: "ok" },
        { id: "p1_on", name: "p1 + fast-pp ON (290 MB)", wall: 8.65, ttft: 7.29, tok: "FAIL floor", status: "fail" }
      ]
    },
    "16": {
      title: "16 friends arriving at once: p16 with fast-prefill wins by 1.83x",
      verdict: "At N = 16, p16 + fast-prefill cuts total wait from 18.38 s to 10.04 s (1.83x), slashes p95 first-word wait from 16.65 s to 4.27 s (3.9x), and hits 306.1 tok/s with 1,322 MB free. Stacking fast-prefill (~6.0 GB workspace) onto p1 leaves only 290 MB free and breaks the 512 MB safety floor!",
      winner: "p16_on",
      maxWall: 19.0,
      lanes: [
        { id: "p1_off", name: "p1 (PASTree, fast-pp OFF)", wall: 18.38, ttft: 16.65, tok: "167.2 tok/s", status: "ok" },
        { id: "p8_on", name: "p8 (fast-prefill ON)", wall: 13.89, ttft: 8.88, tok: "221.1 tok/s", status: "ok" },
        { id: "p16_off", name: "p16 (fast-prefill OFF)", wall: 12.17, ttft: 6.40, tok: "252.5 tok/s", status: "ok" },
        { id: "p16_on", name: "p16 (fast-prefill ON)", wall: 10.04, ttft: 4.27, tok: "306.1 tok/s", status: "win" },
        { id: "p1_on", name: "p1 + fast-pp ON (290 MB)", wall: 17.19, ttft: 15.63, tok: "FAIL floor", status: "fail" }
      ]
    }
  };

  const raceTitle = document.getElementById("raceTitle");
  const raceLanes = document.getElementById("raceLanes");
  const raceVerdict = document.getElementById("raceVerdict");
  const replayRaceBtn = document.getElementById("replayRaceBtn");
  const raceTableRows = Array.from(document.querySelectorAll("#raceTableBody tr"));

  let currentFriends = "16";

  function renderRace(nKey, animate = true) {
    currentFriends = nKey;
    const data = RACE_DATA[nKey];
    raceTitle.textContent = data.title;
    raceVerdict.textContent = data.verdict;

    raceTableRows.forEach((tr) => {
      const m = tr.getAttribute("data-mode");
      tr.classList.toggle("is-row-win", m === data.winner);
      tr.classList.toggle("is-row-fail", m === "p1_on");
    });

    raceLanes.innerHTML = "";
    data.lanes.forEach((lane) => {
      const wallPct = Math.round((lane.wall / data.maxWall) * 100);
      const ttftPct = Math.round((lane.ttft / data.maxWall) * 100);
      const row = document.createElement("div");
      row.className = "race-lane";
      const barCls = lane.status === "win" ? "is-winner" : lane.status === "fail" ? "is-fail" : "";
      row.innerHTML = `
        <div class="race-name">${lane.name}</div>
        <div class="race-track" title="Total wall: ${lane.wall} s, p95 TTFT: ${lane.ttft} s">
          <div class="race-progress ${barCls}" style="width: ${animate && !prefersReducedMotion ? 0 : wallPct}%;"></div>
          <div class="race-ttft-tick" style="left: ${ttftPct}%;" title="p95 first word: ${lane.ttft} s"></div>
        </div>
        <div class="race-time">${lane.wall.toFixed(2)} s<br><span class="muted-text">${lane.tok}</span></div>
      `;
      raceLanes.appendChild(row);
      if (animate && !prefersReducedMotion) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const prog = row.querySelector(".race-progress");
            if (prog) prog.style.width = wallPct + "%";
          });
        });
      }
    });
  }

  document.querySelectorAll('input[name="friendCount"]').forEach((el) => {
    el.addEventListener("change", () => renderRace(el.value, true));
  });
  replayRaceBtn.addEventListener("click", () => renderRace(currentFriends, true));
  renderRace("16", false);

  /* -----------------------------------------------------------
     TOY 6: Host CPU Core Partitioning
     ----------------------------------------------------------- */
  const coreGrid = document.getElementById("coreGrid");
  const cpuHeading = document.getElementById("cpuHeading");
  const cpuSub = document.getElementById("cpuSub");
  const cpuDecode = document.getElementById("cpuDecode");
  const cpuPrefill = document.getElementById("cpuPrefill");
  const cpuWait = document.getElementById("cpuWait");

  function renderCores(mode) {
    coreGrid.innerHTML = "";
    for (let i = 0; i < 16; i++) {
      const cell = document.createElement("div");
      if (mode === "split") {
        const isA = i < 8;
        cell.className = "core-cell " + (isA ? "is-worker-a" : "is-worker-b");
        cell.textContent = isA ? "A" + (i + 1) : "B" + (i - 7);
      } else {
        cell.className = "core-cell is-clash";
        cell.textContent = "A/B";
      }
      coreGrid.appendChild(cell);
    }

    if (mode === "split") {
      cpuHeading.textContent = "Non-overlapping cores: Worker A and Worker B fly";
      cpuSub.textContent = "Tundra automatically splits physical cores across services while honoring container cpuset limits.";
      cpuDecode.textContent = "263 tok/s (+81%)";
      cpuDecode.className = "is-ok";
      cpuPrefill.textContent = "2,930 tok/s (+92%)";
      cpuPrefill.className = "is-ok";
      cpuWait.textContent = "1.4 ms";
      cpuWait.className = "is-ok";
    } else {
      cpuHeading.textContent = "Shared CPU cores: workers trip over each other's caches";
      cpuSub.textContent = "Tokenization, N-gram RAM reads, CPU vision, and HTTP threads fight for the same physical cores.";
      cpuDecode.textContent = "145 tok/s";
      cpuDecode.className = "is-danger";
      cpuPrefill.textContent = "1,524 tok/s";
      cpuPrefill.className = "is-danger";
      cpuWait.textContent = "2,743 ms!";
      cpuWait.className = "is-danger";
    }
  }

  document.querySelectorAll('input[name="cpuMode"]').forEach((el) => {
    el.addEventListener("change", () => renderCores(el.value));
  });
  renderCores("split");

  /* -----------------------------------------------------------
     CLOSING QUIZ
     ----------------------------------------------------------- */
  const QUIZ_NOTES = [
    "Spot on! Down adds straight back into the residual stream, so giving it FROST4 protects every downstream layer at only ~0.29 bpw average cost.",
    "Yes! All 10,240 experts stay pinned on the RTX 3090 while older KV pages stream cleanly across 2.58 GB of pinned host RAM, leaving ~756 MB free.",
    "Bingo! Filtered sampling (top_k > 0, top_p < 1.0, or min_p > 0) disables GPU Gumbel-max tree drafting on the Glimmer runner and drops to ~41 tok/s.",
    "Exact match! At N = 16, p16 + fast-prefill hits 306.1 tok/s in 10.04 s with 1,322 MB free, while p1 + fast-prefill breaks the 512 MB VRAM floor."
  ];

  document.querySelectorAll(".quiz-item").forEach((item) => {
    const qIdx = Number(item.getAttribute("data-q"));
    const buttons = Array.from(item.querySelectorAll(".quiz-choice"));
    const feedback = item.querySelector(".quiz-feedback");
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        buttons.forEach((b) => b.classList.remove("is-correct", "is-wrong"));
        const right = btn.getAttribute("data-correct") === "true";
        btn.classList.add(right ? "is-correct" : "is-wrong");
        feedback.textContent = right ? QUIZ_NOTES[qIdx] : "Not quite! Try another answer.";
      });
    });
  });
})();
