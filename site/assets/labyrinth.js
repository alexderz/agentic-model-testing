// Safe Client-Side Test 7 Multi-Floor Labyrinth Explorer (bakeoff-labyrinth/1).
// Fetches static JSON validated against LABYRINTH_RE, runs deterministic 3D BFS + 10-rule verifier,
// and renders all 3 floors (16x16 each) via native SVG. Zero iframes, zero model script execution!

import {
  el, svg, clear, isLabyrinthUrl, familyChip, verdictChip, rateChip, kindChip,
  fmt, fmtTokS, fmtTtft, fmtDuration, shortLabel, decodeFigure,
} from './dom.js';
import { petalScore } from './charts.js';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const PALETTE_SWATCH = {
  stone_bricks: '#8c96a4', mossy_stone_bricks: '#6f9c72', cracked_stone_bricks: '#7a828f',
  deepslate_bricks: '#556072', deepslate_tiles: '#434d5e', polished_blackstone_bricks: '#4c4654',
  bricks: '#b86858', mud_bricks: '#9e846c', sandstone: '#dfc98f', red_sandstone: '#c97448',
  prismarine_bricks: '#48b5a6', nether_bricks: '#7c3f49', end_stone_bricks: '#dad59f',
  quartz_block: '#eceae4', purpur_block: '#a676b5', oak_planks: '#b9935a',
  spruce_planks: '#7a5938', dark_oak_planks: '#563c27', cherry_planks: '#df99b0',
  bamboo_planks: '#cbb656', copper_block: '#cc7b59', tuff_bricks: '#7c8279',
};
const VALID_BLOCKS = new Set(Object.keys(PALETTE_SWATCH));

const DIRS = {
  N: { df: 0, dx: 0, dz: -1, opp: 'S' },
  S: { df: 0, dx: 0, dz: 1, opp: 'N' },
  E: { df: 0, dx: 1, dz: 0, opp: 'W' },
  W: { df: 0, dx: -1, dz: 0, opp: 'E' },
  U: { df: 1, dx: 0, dz: 0, opp: 'D' },
  D: { df: -1, dx: 0, dz: 0, opp: 'U' },
};

const keyOf = (f, x, z) => `${f},${x},${z}`;

export function validateLabyrinthSchema(data) {
  if (!data || typeof data !== 'object' || data.format !== 'bakeoff-labyrinth/1') return false;
  if (typeof data.title !== 'string' || !data.title.trim()) return false;
  if (!Array.isArray(data.cells) || data.cells.length !== 3) return false;
  for (let f = 0; f < 3; f++) {
    if (!Array.isArray(data.cells[f]) || data.cells[f].length !== 16) return false;
    for (let z = 0; z < 16; z++) {
      if (!Array.isArray(data.cells[f][z]) || data.cells[f][z].length !== 16) return false;
      for (let x = 0; x < 16; x++) {
        const cell = data.cells[f][z][x];
        if (typeof cell !== 'string' || !/^[NESWUD]{1,6}$/.test(cell)) return false;
      }
    }
  }
  if (!Array.isArray(data.checkpoints) || data.checkpoints.length !== 4) return false;
  if (!data.palette || typeof data.palette !== 'object') return false;
  return true;
}

// Deterministic client-side 3D BFS + 10-rule labyrinth verifier
export function analyzeLabyrinth(data) {
  const cells = data.cells;
  let symmetryOk = true;
  let edgeCount = 0;
  let deadEnds = 0;
  let maxStraight = 0;
  const stairs = []; // { f, x, z, dir }
  const stairs01 = [];
  const stairs12 = [];
  let stairsOuterOk = true;

  for (let f = 0; f < 3; f++) {
    for (let z = 0; z < 16; z++) {
      for (let x = 0; x < 16; x++) {
        const s = cells[f][z][x];
        if (s.length === 1) deadEnds++;
        for (const ch of s) {
          const d = DIRS[ch];
          const nf = f + d.df, nx = x + d.dx, nz = z + d.dz;
          const isEntrance = f === 0 && x === 0 && z === 0 && ch === 'W';
          const isExit = f === 2 && x === 15 && z === 15 && ch === 'E';
          if (nf < 0 || nf > 2 || nx < 0 || nx > 15 || nz < 0 || nz > 15) {
            if (!isEntrance && !isExit) symmetryOk = false;
            continue;
          }
          if (!cells[nf][nz][nx].includes(d.opp)) symmetryOk = false;
          edgeCount++;
          if (ch === 'U') {
            stairs.push({ f, x, z, toF: nf });
            if (f === 0) stairs01.push({ x, z });
            if (f === 1) stairs12.push({ x, z });
            if (x === 0 || x === 15 || z === 0 || z === 15) stairsOuterOk = false;
          }
        }
      }
    }
  }
  const undirectedEdges = edgeCount / 2;

  // Check stair non-adjacency per floor
  const noAdjacent = (list) => {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (Math.abs(list[i].x - list[j].x) + Math.abs(list[i].z - list[j].z) <= 1) return false;
      }
    }
    return true;
  };
  const stairsNonAdj = noAdjacent(stairs01) && noAdjacent(stairs12);
  const stairsCountOk = stairs01.length >= 3 && stairs01.length <= 6 && stairs12.length >= 3 && stairs12.length <= 6;

  // Max straight corridor along E and S rays
  for (let f = 0; f < 3; f++) {
    for (let z = 0; z < 16; z++) {
      let run = 0;
      for (let x = 0; x < 16; x++) {
        if (cells[f][z][x].includes('E') && x < 15) { run++; if (run > maxStraight) maxStraight = run; }
        else run = 0;
      }
    }
    for (let x = 0; x < 16; x++) {
      let run = 0;
      for (let z = 0; z < 16; z++) {
        if (cells[f][z][x].includes('S') && z < 15) { run++; if (run > maxStraight) maxStraight = run; }
        else run = 0;
      }
    }
  }

  // 3D BFS from (0,0,0) across entire graph
  const parent = new Map();
  const dist = new Map();
  const startK = keyOf(0, 0, 0);
  const exitK = keyOf(2, 15, 15);
  const queue = [{ f: 0, x: 0, z: 0 }];
  dist.set(startK, 0);
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const ck = keyOf(cur.f, cur.x, cur.z);
    const cd = dist.get(ck);
    for (const ch of cells[cur.f][cur.z][cur.x]) {
      const d = DIRS[ch];
      const nf = cur.f + d.df, nx = cur.x + d.dx, nz = cur.z + d.dz;
      if (nf < 0 || nf > 2 || nx < 0 || nx > 15 || nz < 0 || nz > 15) continue;
      const nk = keyOf(nf, nx, nz);
      if (!dist.has(nk)) {
        dist.set(nk, cd + 1);
        parent.set(nk, ck);
        queue.push({ f: nf, x: nx, z: nz });
      }
    }
  }

  const reachable = dist.size;
  const path = [];
  if (dist.has(exitK)) {
    let k = exitK;
    while (k) {
      const [f, x, z] = k.split(',').map(Number);
      path.push({ f, x, z, key: k });
      k = parent.get(k);
    }
    path.reverse();
  }

  const pathSet = new Map();
  path.forEach((p, idx) => pathSet.set(p.key, idx));

  let floorChanges = 0;
  let routeJunctions = 0;
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (i > 0 && p.f !== path[i - 1].f) floorChanges++;
    if (cells[p.f][p.z][p.x].length >= 3) routeJunctions++;
  }
  const routeLen = path.length > 0 ? path.length - 1 : 0;

  // Checkpoints check
  const expectedFloors = [0, 2, 1, 2];
  const cpIndices = data.checkpoints.map((cp) => pathSet.get(keyOf(cp.floor, cp.x, cp.z)) ?? -1);
  const cpFloorsOk = data.checkpoints.every((cp, i) => cp.floor === expectedFloors[i]);
  const cpOnRouteOrdered = cpIndices.every((idx, i) => idx > 0 && (i === 0 || idx > cpIndices[i - 1]));
  const cpSpaced = cpOnRouteOrdered &&
    cpIndices[0] >= 30 &&
    cpIndices[1] - cpIndices[0] >= 30 &&
    cpIndices[2] - cpIndices[1] >= 30 &&
    cpIndices[3] - cpIndices[2] >= 30 &&
    (routeLen - cpIndices[3]) >= 30;

  // Palette check
  const pVals = [data.palette['0'], data.palette['1'], data.palette['2']];
  const paletteOk = new Set(pVals).size === 3 && pVals.every((v) => VALID_BLOCKS.has(v));

  const rules = [
    { id: 1, name: 'Opening symmetry & outer walls', pass: symmetryOk, detail: symmetryOk ? 'Reciprocal + sealed' : 'Mismatch found' },
    { id: 2, name: 'Perfect maze (768 cells, 0 loops)', pass: reachable === 768 && undirectedEdges === 767, detail: `${reachable}/768 cells · ${undirectedEdges} edges` },
    { id: 3, name: 'Stairs (3–6/pair, off rim, spaced)', pass: stairsCountOk && stairsOuterOk && stairsNonAdj, detail: `F0↔F1: ${stairs01.length} · F1↔F2: ${stairs12.length}` },
    { id: 4, name: 'Route length (≥ 250 steps)', pass: routeLen >= 250, detail: `${routeLen} steps${routeLen >= 320 ? ' (extra credit)' : ''}` },
    { id: 5, name: 'Floor changes on route (≥ 4)', pass: floorChanges >= 4, detail: `${floorChanges} changes${floorChanges >= 6 ? ' (extra credit)' : ''}` },
    { id: 6, name: 'Checkpoints F0→F2→F1→F2 (≥30 gap)', pass: cpFloorsOk && cpSpaced, detail: cpOnRouteOrdered ? cpIndices.join(' → ') : 'Off route/order' },
    { id: 7, name: 'Route junctions (≥ 45)', pass: routeJunctions >= 45, detail: `${routeJunctions} junctions` },
    { id: 8, name: 'Dead ends (≥ 120)', pass: deadEnds >= 120, detail: `${deadEnds} dead ends` },
    { id: 9, name: 'Max straight corridor (≤ 5)', pass: maxStraight <= 5, detail: `${maxStraight} cells` },
    { id: 10, name: '3 distinct valid wall materials', pass: paletteOk, detail: pVals.map((v) => String(v || '').replace(/_/g, ' ')).join(' · ') },
  ];

  return { path, pathSet, stairs, routeLen, floorChanges, routeJunctions, deadEnds, maxStraight, rules };
}

// Compact museum card mini-preview for Test 7 Labyrinths (zero extra fetches on gallery mount)
export function labyrinthMiniPreview(item) {
  const meta = item.labyrinth_meta || {};
  const pal = meta.palette || {};
  const c0 = PALETTE_SWATCH[pal['0']] || '#2ce0cf';
  const c1 = PALETTE_SWATCH[pal['1']] || '#729bff';
  const c2 = PALETTE_SWATCH[pal['2']] || '#f5c754';

  const previewSvg = svg('svg', { class: 'lab-mini-svg', viewBox: '0 0 240 68', 'aria-hidden': 'true' });
  [0, 1, 2].forEach((f, idx) => {
    const ox = 8 + idx * 78;
    const col = [c0, c1, c2][idx];
    previewSvg.appendChild(svg('rect', { x: ox, y: 6, width: 66, height: 56, rx: 4, fill: '#081120', stroke: col, 'stroke-width': 1.5 }));
    for (let g = 1; g < 4; g++) {
      previewSvg.appendChild(svg('line', { x1: ox + g * 16.5, y1: 6, x2: ox + g * 16.5, y2: 62, stroke: col, 'stroke-opacity': 0.25, 'stroke-width': 0.8 }));
      previewSvg.appendChild(svg('line', { x1: ox, y1: 6 + g * 14, x2: ox + 66, y2: 6 + g * 14, stroke: col, 'stroke-opacity': 0.25, 'stroke-width': 0.8 }));
    }
    previewSvg.appendChild(svg('path', {
      d: `M ${ox + 8} ${52 - idx * 8} L ${ox + 26} ${52 - idx * 8} L ${ox + 26} ${20 + idx * 6} L ${ox + 56} ${20 + idx * 6}`,
      fill: 'none', stroke: '#2ce0cf', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }));
    previewSvg.appendChild(svg('text', { x: ox + 5, y: 17, fill: col, 'font-size': 8.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, `F${f}`));
  });

  return el('div', { class: 'lab-mini' },
    el('div', { class: 'lab-mini-title' }, meta.title || '3-Floor 16×16 Labyrinth'),
    previewSvg,
    el('div', { class: 'lab-mini-stats' },
      meta.path_length != null ? el('span', {}, `${meta.path_length} steps`) : null,
      meta.floor_changes != null ? el('span', {}, `${meta.floor_changes} stairs`) : null,
      meta.dead_ends != null ? el('span', {}, `${meta.dead_ends} dead ends`) : null));
}

// Render one 16x16 floor as crisp interactive SVG
function renderFloorSvg(data, analysis, floor, opts, onHoverStair) {
  const CS = 18;
  const PAD = 14;
  const SIZE = 16 * CS + PAD * 2;
  const blockName = data.palette[String(floor)] || 'stone_bricks';
  const wallColor = PALETTE_SWATCH[blockName] || '#729bff';
  const cells = data.cells[floor];

  const root = svg('svg', {
    class: 'lab-svg',
    viewBox: `0 0 ${SIZE} ${SIZE}`,
    role: 'img',
    'aria-label': `Floor ${floor} (${blockName.replace(/_/g, ' ')}) of ${data.title}`,
  });

  // Optional topology shading (dead ends & route junctions)
  if (opts.showTopology) {
    for (let z = 0; z < 16; z++) {
      for (let x = 0; x < 16; x++) {
        const deg = cells[z][x].length;
        const onRoute = analysis.pathSet.has(keyOf(floor, x, z));
        if (deg === 1) {
          root.appendChild(svg('rect', { x: PAD + x * CS + 2, y: PAD + z * CS + 2, width: CS - 4, height: CS - 4, fill: 'rgba(255, 122, 153, 0.24)', rx: 2 }));
        } else if (deg >= 3 && onRoute) {
          root.appendChild(svg('rect', { x: PAD + x * CS + 2, y: PAD + z * CS + 2, width: CS - 4, height: CS - 4, fill: 'rgba(186, 150, 255, 0.28)', rx: 2 }));
        }
      }
    }
  }

  // Highlighted partner stair cell
  if (opts.highlightCell && opts.highlightCell.f === floor) {
    const hc = opts.highlightCell;
    root.appendChild(svg('rect', {
      x: PAD + hc.x * CS + 1, y: PAD + hc.z * CS + 1, width: CS - 2, height: CS - 2,
      fill: 'rgba(245, 199, 84, 0.38)', stroke: '#f5c754', 'stroke-width': 1.5, rx: 2,
    }));
  }

  // Solution path segments on this floor
  if (opts.showPath && analysis.path.length > 1) {
    const segs = [];
    for (let i = 1; i < analysis.path.length; i++) {
      const a = analysis.path[i - 1];
      const b = analysis.path[i];
      if (a.f === floor && b.f === floor) {
        segs.push(`M ${PAD + a.x * CS + CS / 2} ${PAD + a.z * CS + CS / 2} L ${PAD + b.x * CS + CS / 2} ${PAD + b.z * CS + CS / 2}`);
      }
    }
    if (segs.length) {
      root.appendChild(svg('path', {
        d: segs.join(' '),
        fill: 'none',
        stroke: '#2ce0cf',
        'stroke-width': 3.2,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.88,
      }));
    }
  }

  // Carved walls
  const wallD = [];
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      const s = cells[z][x];
      const x0 = PAD + x * CS, y0 = PAD + z * CS;
      if (!s.includes('N')) wallD.push(`M ${x0} ${y0} H ${x0 + CS}`);
      if (!s.includes('W')) wallD.push(`M ${x0} ${y0} V ${y0 + CS}`);
      if (z === 15 && !s.includes('S')) wallD.push(`M ${x0} ${y0 + CS} H ${x0 + CS}`);
      if (x === 15 && !s.includes('E')) wallD.push(`M ${x0 + CS} ${y0} V ${y0 + CS}`);
    }
  }
  root.appendChild(svg('path', { d: wallD.join(' '), fill: 'none', stroke: wallColor, 'stroke-width': 1.8, 'stroke-linecap': 'square' }));

  // Stairs (U / D)
  if (opts.showStairs) {
    for (let z = 0; z < 16; z++) {
      for (let x = 0; x < 16; x++) {
        const s = cells[z][x];
        const hasU = s.includes('U');
        const hasD = s.includes('D');
        if (!hasU && !hasD) continue;
        const cx = PAD + x * CS + CS / 2;
        const cy = PAD + z * CS + CS / 2;
        const lbl = hasU && hasD ? '↕' : hasU ? 'U' : 'D';
        const partnerF = hasU ? floor + 1 : floor - 1;
        const g = svg('g', { tabindex: 0, style: { cursor: 'pointer' } });
        g.appendChild(svg('title', {}, `Stair ${lbl} at (${x},${z}) → Floor ${partnerF}`));
        g.appendChild(svg('circle', { cx, cy, r: 5.8, fill: hasU ? '#f5c754' : '#729bff', stroke: '#07101a', 'stroke-width': 1 }));
        g.appendChild(svg('text', { x: cx, y: cy + 3, 'text-anchor': 'middle', fill: '#07101a', 'font-size': 8.5, 'font-weight': 700, 'font-family': 'ui-monospace, monospace' }, lbl));
        const enter = () => onHoverStair({ f: partnerF, x, z });
        const leave = () => onHoverStair(null);
        g.addEventListener('mouseenter', enter);
        g.addEventListener('mouseleave', leave);
        g.addEventListener('focus', enter);
        g.addEventListener('blur', leave);
        root.appendChild(g);
      }
    }
  }

  // Entrance & Exit markers
  if (floor === 0) {
    root.appendChild(svg('circle', { cx: PAD + CS / 2, cy: PAD + CS / 2, r: 5, fill: '#3fe39e', stroke: '#07101a', 'stroke-width': 1.2 }));
    root.appendChild(svg('text', { x: 2, y: PAD + CS / 2 + 3, fill: '#3fe39e', 'font-size': 8, 'font-weight': 700, 'font-family': 'ui-monospace, monospace' }, 'IN'));
  }
  if (floor === 2) {
    root.appendChild(svg('circle', { cx: PAD + 15 * CS + CS / 2, cy: PAD + 15 * CS + CS / 2, r: 5, fill: '#ff7a99', stroke: '#07101a', 'stroke-width': 1.2 }));
    root.appendChild(svg('text', { x: PAD + 16 * CS + 1, y: PAD + 15 * CS + CS / 2 + 3, fill: '#ff7a99', 'font-size': 7.5, 'font-weight': 700, 'font-family': 'ui-monospace, monospace' }, 'EX'));
  }

  // Ordered checkpoints
  if (opts.showCheckpoints) {
    data.checkpoints.forEach((cp, idx) => {
      if (cp.floor !== floor) return;
      const cx = PAD + cp.x * CS + CS / 2;
      const cy = PAD + cp.z * CS + CS / 2;
      const g = svg('g', {});
      g.appendChild(svg('title', {}, `CP${idx + 1}: ${cp.name} (F${cp.floor} ${cp.x},${cp.z})`));
      g.appendChild(svg('rect', { x: cx - 6.5, y: cy - 6.5, width: 13, height: 13, rx: 3, fill: '#ba96ff', stroke: '#07101a', 'stroke-width': 1.2 }));
      g.appendChild(svg('text', { x: cx, y: cy + 3, 'text-anchor': 'middle', fill: '#07101a', 'font-size': 8.5, 'font-weight': 700, 'font-family': 'ui-monospace, monospace' }, String(idx + 1)));
      root.appendChild(g);
    });
  }

  return root;
}

// Interactive <dialog> Labyrinth Explorer
let dlg = null;
let state = null; // { items, index, store, returnTo, onSelectModel, data, analysis, viewMode, opts }
const jsonCache = new Map();

export function openLabyrinth(items, index, store, { returnTo = null, onSelectModel = null } = {}) {
  const valid = (items || []).filter((it) => it && it.labyrinth_url && isLabyrinthUrl(it.labyrinth_url));
  if (!valid.length) return;
  const start = Math.max(0, valid.indexOf(items[index]));
  state = {
    items: valid,
    index: start,
    store,
    returnTo,
    onSelectModel,
    data: null,
    analysis: null,
    viewMode: 'all', // 'all' | '0' | '1' | '2'
    opts: { showPath: true, showStairs: true, showCheckpoints: true, showTopology: false, highlightCell: null },
  };
  buildDialog();
  document.body.classList.add('modal-open');
  if (!dlg.open) dlg.showModal();
  loadCurrent();
}

function buildDialog() {
  if (dlg) return;
  dlg = el('dialog', { class: 'viewer-dlg', 'aria-labelledby': 'lab-title' });
  const closeBtn = el('button', { type: 'button', class: 'vclose', 'aria-label': 'Close labyrinth explorer' }, '×');
  closeBtn.addEventListener('click', closeLabyrinth);
  const prev = el('button', { type: 'button', class: 'vnav prev', 'aria-label': 'Previous labyrinth' }, '‹');
  const next = el('button', { type: 'button', class: 'vnav next', 'aria-label': 'Next labyrinth' }, '›');
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));

  dlg.append(
    el('header', { class: 'vhead' },
      el('span', { class: 'kicker' }, 'Test 7 · 3D Labyrinth'),
      el('h2', { id: 'lab-title' }),
      el('span', { class: 'vpos', 'aria-live': 'polite' }),
      closeBtn),
    el('div', { class: 'vmain' },
      el('div', { class: 'lab-stage' }),
      el('aside', { class: 'vside' })),
    el('footer', { class: 'vfoot' },
      prev,
      el('span', { class: 'vhint' }, 'Safe client-side JSON renderer · ← / → step · Esc closes'),
      next),
  );

  dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeLabyrinth(); });
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); return; }
    if (e.key !== 'Tab') return;
    const nodes = [...dlg.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length > 0);
    if (!nodes.length) return;
    const first = nodes[0], last = nodes[nodes.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeLabyrinth(); });
  document.body.appendChild(dlg);
}

function step(delta) {
  if (!state || state.items.length < 2) return;
  const n = state.items.length;
  state.index = (state.index + delta + n) % n;
  state.opts.highlightCell = null;
  loadCurrent();
}

async function loadCurrent() {
  const item = state.items[state.index];
  const m = state.store.modelOf(item.model_id);
  const stage = dlg.querySelector('.lab-stage');
  const side = dlg.querySelector('.vside');
  clear(stage);
  stage.appendChild(el('p', { class: 'kicker' }, 'Loading labyrinth JSON…'));
  dlg.querySelector('#lab-title').textContent = `${shortLabel(m, 30)} · ${(item.labyrinth_meta && item.labyrinth_meta.title) || item.case}`;
  dlg.querySelector('.vpos').textContent = `${state.index + 1} / ${state.items.length}`;
  dlg.querySelectorAll('.vnav').forEach((b) => { b.disabled = state.items.length < 2; });

  try {
    let data = jsonCache.get(item.labyrinth_url);
    if (!data) {
      const res = await fetch(item.labyrinth_url, { credentials: 'omit' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
      if (!validateLabyrinthSchema(data)) throw new Error('Invalid bakeoff-labyrinth/1 structure');
      jsonCache.set(item.labyrinth_url, data);
    }
    if (!state || state.items[state.index] !== item) return;
    state.data = data;
    state.analysis = analyzeLabyrinth(data);
    dlg.querySelector('#lab-title').textContent = `${data.title} · ${shortLabel(m, 26)}`;
    renderStage();
    renderSide(item, m);
    if (!dlg.contains(document.activeElement) || document.activeElement === dlg) dlg.querySelector('.vclose').focus();
  } catch (err) {
    clear(stage);
    stage.appendChild(el('p', { class: 'load-error' }, `Could not load labyrinth JSON: ${err.message}`));
    clear(side);
  }
}

function renderStage() {
  const stage = dlg.querySelector('.lab-stage');
  clear(stage);
  const { data, analysis, viewMode, opts } = state;

  const modeGroup = el('div', { class: 'lab-group', role: 'group', 'aria-label': 'Floor view selector' });
  for (const [id, lbl] of [['all', 'All 3 Floors'], ['0', 'Floor 0'], ['1', 'Floor 1'], ['2', 'Floor 2']]) {
    const b = el('button', { type: 'button', class: 'pill', 'aria-pressed': String(viewMode === id) }, lbl);
    b.addEventListener('click', () => { state.viewMode = id; renderStage(); });
    modeGroup.appendChild(b);
  }

  const toggleGroup = el('div', { class: 'lab-group', role: 'group', 'aria-label': 'Maze overlays' });
  const toggles = [
    ['showPath', `3D BFS Path (${analysis.routeLen})`],
    ['showStairs', 'Stairs U/D'],
    ['showCheckpoints', 'Checkpoints'],
    ['showTopology', 'Junctions & Dead Ends'],
  ];
  for (const [key, lbl] of toggles) {
    const b = el('button', { type: 'button', class: 'pill', 'aria-pressed': String(Boolean(opts[key])) }, lbl);
    b.addEventListener('click', () => { opts[key] = !opts[key]; renderStage(); });
    toggleGroup.appendChild(b);
  }

  const boards = el('div', { class: `lab-boards${viewMode === 'all' ? '' : ' single'}` });
  const floors = viewMode === 'all' ? [0, 1, 2] : [Number(viewMode)];

  const onHoverStair = (cell) => {
    const prev = opts.highlightCell;
    if ((!prev && !cell) || (prev && cell && prev.f === cell.f && prev.x === cell.x && prev.z === cell.z)) return;
    opts.highlightCell = cell;
    // Update boards without rebuilding controls
    clear(boards);
    drawBoards(boards, floors, onHoverStair);
  };

  drawBoards(boards, floors, onHoverStair);
  stage.append(el('div', { class: 'lab-controls' }, modeGroup, toggleGroup), boards);
}

function drawBoards(boards, floors, onHoverStair) {
  const { data, analysis, opts } = state;
  for (const f of floors) {
    const block = data.palette[String(f)] || 'stone_bricks';
    const swatch = PALETTE_SWATCH[block] || '#729bff';
    boards.appendChild(el('div', { class: 'lab-floor-card' },
      el('div', { class: 'lab-floor-head' },
        el('strong', { class: 'mono' }, `Floor ${f}`),
        el('span', { class: 'chip fam', style: { '--c': swatch } },
          el('i', { class: 'swatch', 'aria-hidden': 'true' }), block.replace(/_/g, ' '))),
      renderFloorSvg(data, analysis, f, opts, onHoverStair)));
  }
}

function renderSide(item, m) {
  const side = dlg.querySelector('.vside');
  clear(side);
  const { data, analysis } = state;
  const sp = item.speed || {};
  const score = item.score || {};
  const passCount = analysis.rules.filter((r) => r.pass).length;

  const modelBtn = el('button', { type: 'button', class: 'btn btn-sm' }, 'Open Model Drawer →');
  modelBtn.addEventListener('click', () => {
    const cb = state && state.onSelectModel;
    closeLabyrinth();
    if (cb) cb(m.id);
  });

  const cpList = el('ol', { style: { margin: '4px 0 0', paddingLeft: '18px', fontSize: '0.8rem', color: 'var(--color-on-surface-muted)' } },
    ...data.checkpoints.map((cp) => el('li', {}, el('strong', { style: { color: 'var(--color-on-surface)' } }, cp.name), ` (F${cp.floor} · ${cp.x},${cp.z})`)));

  const rulesList = el('ul', { class: 'lab-rules' },
    ...analysis.rules.map((r) => el('li', { class: 'lab-rule' },
      el('span', {}, el('strong', {}, `${r.id}. ${r.name}`), el('div', { class: 'mono muted', style: { fontSize: '0.7rem' } }, r.detail)),
      verdictChip(r.pass ? 'pass' : 'fail'))));

  side.append(
    el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' } },
      familyChip(m.family, state.store.familyColor(m.family)),
      verdictChip(item.status),
      rateChip(sp.rate_kind || 'agent-run'),
      m.uncensored ? kindChip('uncensored', 'cat-unc') : null),
    el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
      el('span', { class: 'mono muted', style: { fontSize: '0.72rem', wordBreak: 'break-all' } }, item.case),
      modelBtn),
    el('div', { style: { display: 'grid', gridTemplateColumns: '64px 1fr', gap: '12px', alignItems: 'center' } },
      petalScore(score, item.rubric_axes, 62),
      el('div', {},
        el('div', { class: 'mono', style: { fontSize: '1.05rem', fontWeight: '700' } }, score.display || `${fmt(score.value)}/10`),
        el('div', { class: 'muted', style: { fontSize: '0.78rem' } }, `Client 3D verifier: ${passCount}/10 rules passed`))),
    el('dl', { class: 'vnums' },
      el('div', {}, el('dt', {}, 'Agent-Run Speed'), el('dd', {}, fmtTokS(sp.tok_s), decodeFigure(sp))),
      el('div', {}, el('dt', {}, 'TTFT'), el('dd', {}, fmtTtft(sp.ttft_s))),
      el('div', {}, el('dt', {}, 'Wall Time'), el('dd', {}, fmtDuration(sp.wall_s))),
      el('div', {}, el('dt', {}, '3D BFS Route'), el('dd', {}, `${analysis.routeLen} steps`))),
    el('div', {}, el('div', { class: 'kicker' }, 'Ordered Checkpoints (F0 → F2 → F1 → F2)'), cpList),
    el('details', { class: 'fold', open: true },
      el('summary', {}, `Client-Side 10-Rule Verifier (${passCount}/10)`),
      el('div', {}, rulesList)),
    item.note
      ? el('details', { class: 'fold' },
          el('summary', {}, 'Grader note'),
          el('p', {}, item.note))
      : null,
    el('p', { class: 'vunedited' }, 'Rendered natively in SVG from validated static JSON (bakeoff-labyrinth/1). Zero model code is executed.'),
  );
}

export function closeLabyrinth() {
  if (!dlg || !state) return;
  const returnTo = state.returnTo;
  state = null;
  if (dlg.open) dlg.close();
  document.body.classList.remove('modal-open');
  if (returnTo && returnTo.isConnected) returnTo.focus();
  else { const app = document.getElementById('app'); if (app) app.focus(); }
}
