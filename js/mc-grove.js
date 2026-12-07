/* MCGrove: the living canvas for the Tree and Forest views.
   Notes keep a readable size; you move around them instead of the view shrinking them.
     wheel / pinch          zoom where the pointer is          drag the ground      pan
     click a note           select it: its card, its links     double-click         fly to it and unfold
     ± on a note            fold / unfold its branches         drag a note onto another: move it there
                                                               (from a bush, or with Ctrl: also put it there)
     Shift-drag a note onto another (or 🔗 on its card): connect them, one way → or both ways ↔; click a line to change it
     the tree buttons fly to a tree; the find box lights up matches anywhere (folded ones unfold) and Enter flies to the next
     keys: + − zoom, 0 fit all, F fly to the selected note, arrows walk the tree, Enter opens it, Space folds
   Far out, the small leaves turn to dots and only the trees keep their names (semantic zoom).
   The host gives a ctx with the data and the actions; the grove only draws and listens. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LEAF_MIN = 150, ROW = 118, GAP_TREES = 120, NODE_H = 34;
  const OPEN_KEY = 'mindcraft-grove-open', SHUT_KEY = 'mindcraft-grove-shut';

  function Grove(wrap, ctx) {
    const svg = el('svg', { class: 'mc-grove', tabindex: '0', role: 'application', 'aria-label': 'The grown tree: zoom with the wheel, drag to move around, click a note' }, wrap);
    const defs = el('defs', {}, svg);
    defs.innerHTML = '<filter id="gShadow" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-opacity=".18"/></filter><linearGradient id="gSoil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdb68f" stop-opacity=".55"/><stop offset="1" stop-color="#cdb68f" stop-opacity="0"/></linearGradient><marker id="gArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#c2410c"/></marker>';
    const cam = el('g', { class: 'cam' }, svg);
    const gGround = el('g', {}, cam), gBound = el('g', {}, cam), gRoots = el('g', {}, cam), gEdges = el('g', {}, cam), gTouch = el('g', {}, cam), gRel = el('g', {}, cam), gTemp = el('g', {}, cam), gLinks = el('g', {}, cam), gNodes = el('g', {}, cam);
    const tools = document.createElement('div'); tools.className = 'mc-grove-tools';
    tools.innerHTML = `<button data-z="in" title="Zoom in (+)">＋</button><button data-z="out" title="Zoom out (−)">－</button><button data-z="fit" title="Show everything (0)">⤢ All</button><button data-z="me" title="Fly to the selected note (F)">◎</button><input class="zoom" type="range" min="12" max="300" value="100" title="Zoom (wheel or + −)"><span class="pct" title="Zoom">100%</span><span class="sep"></span><button data-z="more" title="Unfold one more level everywhere">⊕ Unfold</button><button data-z="less" title="Fold back to the first levels">⊖ Fold</button><span class="sep"></span><button data-z="focusmenu" title="Focus: show one tree, bush or branch alone (B: the picked branch, T: its tree)">🔍 Focus ▾</button><span class="focus" hidden></span><input class="find" type="search" placeholder="Find in the forest…" title="Lights up every note that matches, even folded ones; Enter flies to the next"><span class="hits"></span>`;
    // the trees and bushes: a panel on the right that folds away (open or shut is remembered)
    const legend = document.createElement('div'); legend.className = 'mc-legend-panel' + (localStorage.getItem('mindcraft-legend-trees') === 'open' ? '' : ' shut');
    legend.innerHTML = '<button class="lp-head" title="The trees and bushes: click a name to fly to it, 🔍 to see it alone. Click here to show or hide the list">🌳 Trees and bushes <b class="lp-arrow">▾</b></button>';
    legend.querySelector('.lp-head').addEventListener('click', () => { legend.classList.toggle('shut'); localStorage.setItem('mindcraft-legend-trees', legend.classList.contains('shut') ? 'shut' : 'open'); });
    const treesBar = document.createElement('div'); treesBar.className = 'mc-grove-trees'; legend.append(treesBar); wrap.append(legend);
    const chooser = document.createElement('div'); chooser.className = 'mc-grove-card mc-grove-choose'; chooser.hidden = true; wrap.append(chooser);
    wrap.append(tools);
    const focusEl = tools.querySelector('.focus');
    function drawFocus() {
      focusEl.hidden = !focusB; svg.classList.toggle('focused', !!focusB); if (!focusB) return;
      focusEl.innerHTML = `<span class="sep"></span><span class="fpath" title="${esc(focusB.where)}">🔍 ${focusB.where ? esc(focusB.where.split(' › ').slice(-2).join(' › ')) + ' › ' : ''}<b>${esc(ctx.title(focusB.id))}</b></span><button data-z="up" title="Show the branch it grows from">⤴ Up</button><button data-z="unfocus" title="Back to everything (Esc)">✕ All of it</button>`;
    }
    // focus: show one branch alone, planted on its own ground; everything else steps aside
    function focusOn(bid, id) {
      if (!bid) return; const back = focusB ? null : { ...camera };
      focusB = { bid, id: id || (byKey.get(bid) || {}).id, where: ctx.where(bid), back: back || (focusB && focusB.back) };
      opened.add(bid); shut.delete(bid); saveOpen(); select(null); drawFocus(); render(false); fit(0);
    }
    function unfocus() {
      if (!focusB) return; const was = focusB; focusB = null; drawFocus(); render(false); fit(0);
      const n = byKey.get(was.bid); if (n) { select(n.key); flyToNode(n, Math.max(0.8, camera.k)); }
    }
    function focusTree(bid, id) { const t = ctx.topOf && ctx.topOf(bid); if (t) focusOn(t.bid, t.id); }
    // the focus menu: this branch, its tree, or any tree or bush in the forest
    function focusMenu(anchor) {
      const n = byKey.get(sel); const all = ctx.tops('forest'); const r = wrap.getBoundingClientRect(); const a = (anchor || tools).getBoundingClientRect();
      const btn = (bid, id, label, tip) => `<button data-fb="${bid}" data-fi="${id}" title="${esc(tip || '')}" class="${focusB && focusB.bid === bid ? 'on' : ''}">${label}</button>`;
      const trees = all.filter((t) => ctx.kind(t.id) !== 'bush'), bushes = all.filter((t) => ctx.kind(t.id) === 'bush');
      chooser.innerHTML = `<b>🔍 Focus on…</b><p class="dim">Only that shows; everything else steps aside. Esc comes back.</p>` +
        (n ? `<div class="acts">${btn(n.key, n.id, '🌿 This branch', 'B: ' + n.title)}${n.root && n.root !== n ? `<button data-ft="${n.key}" data-fi="${n.id}" title="T: the whole tree it is in">🌳 Its tree</button>` : ''}</div>` : '<p class="dim">Pick a note first to focus on its branch.</p>') +
        `<div class="fl-h">Trees</div><div class="acts">${trees.map((t) => btn(t.bid, t.id, `${esc(ctx.icon(t.id))} ${esc(ctx.title(t.id))}`)).join('')}</div>` +
        (bushes.length ? `<div class="fl-h">Bushes (sources)</div><div class="acts">${bushes.map((t) => btn(t.bid, t.id, `${esc(ctx.icon(t.id))} ${esc(ctx.title(t.id))}`)).join('')}</div>` : '') +
        `<div class="acts">${focusB ? '<button data-fx="1">✕ Show all of it</button>' : ''}<button data-fc="1">Close</button></div>`;
      chooser.hidden = false; chooser.style.left = Math.max(8, Math.min(r.width - 320, a.left - r.left)) + 'px'; chooser.style.top = Math.min(r.height - 200, a.bottom - r.top + 6) + 'px';
      chooser.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; chooser.hidden = true; const d = b.dataset;
        if (d.fb) focusOn(d.fb, d.fi); else if (d.ft) focusTree(d.ft, d.fi); else if (d.fx) unfocus(); };
    }
    function focusUp() { if (!focusB) return; const p = ctx.parentOf && ctx.parentOf(focusB.bid); if (p) focusOn(p.bid, p.id); else unfocus(); }
    const zoomEl = tools.querySelector('.zoom'), pctEl = tools.querySelector('.pct');
    zoomEl.addEventListener('input', () => { const { w, h } = view(); zoomAt(w / 2, h / 2, (+zoomEl.value / 100) / camera.k); });
    zoomEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    const card = document.createElement('div'); card.className = 'mc-grove-card'; card.hidden = true; wrap.append(card);
    const hint = document.createElement('div'); hint.className = 'mc-grove-hint';
    hint.textContent = 'Wheel: zoom · drag the ground: move around · click: select · double-click: fly in · B: focus on a branch · drag a note onto another: move it · Shift-drag: connect'; wrap.append(hint);

    let connectFrom = null, hits = [], hitAt = -1, focusB = null;   // focusB: one branch shown alone, planted as its own tree
    let camera = { x: 0, y: 0, k: 1 }, nodes = [], byKey = new Map(), prevPos = new Map(), sel = null, mode = 'forest', focusId = null, fitted = false;
    const opened = new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '[]')), shut = new Set(JSON.parse(localStorage.getItem(SHUT_KEY) || '[]'));
    const saveOpen = () => { localStorage.setItem(OPEN_KEY, JSON.stringify([...opened].slice(-3000))); localStorage.setItem(SHUT_KEY, JSON.stringify([...shut].slice(-3000))); };
    const isOpen = (key, depth) => (shut.has(key) ? false : opened.has(key) ? true : depth < (mode === 'forest' ? 2 : 3));

    // ---------------------------------------------------------------- layout: each tree shaped by its own organisation
    // No shared rows and no equal slots: a branch rises by how much grows from it (heavy branches reach higher, small
    // ones stay near their parent), subtrees pack against each other's real outline (a small branch tucks in under a
    // big neighbour's canopy), and a note with many plain leaves holds them in a bunch above it instead of a long row.
    // Each tree then gets its own scale so the whole forest fits in about 4 screens: big trees shrink, small ones don't.
    const GAP = 18, H = NODE_H;
    const overlapY = (a, b) => a.y0 < b.y1 + 8 && b.y0 < a.y1 + 8;
    function shiftFor(placed, boxes, gap, minShift) {
      let s = minShift;
      for (const b of boxes) for (const a of placed) if (overlapY(a, b)) s = Math.max(s, a.x1 + gap - b.x0);
      return s;
    }
    const move = (boxes, dx, dy) => boxes.map((b) => ({ x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy }));
    // shape(n): place n's subtree relative to n at (0,0); sets kid.dx/dy (relative to the parent); returns its boxes
    // Growing up the trunk: when what grows from a note would make it wider than its share of the screen, the rest
    // attaches higher up its trunk in tiers, half to the left and half to the right of a clear trunk, like a real
    // tree. So a tree takes the shape of the room it has (tall when the screen holds many trees, wide when few).
    let aspect = 1;   // wanted width : height of one tree, set by layout() from the screen and the number of trees
    const TRUNK = 30;
    function shape(n) {
      const me = { x0: -n.w / 2, x1: n.w / 2, y0: -n.h / 2, y1: n.h / 2 };
      n.attach = 0;
      if (!n.kids.length) { n.size = 1; return [me]; }
      const branches = n.kids.filter((k) => k.kids.length), leaves = n.kids.filter((k) => !k.kids.length);
      n.size = 1 + branches.reduce((a, k) => a + 0, 0);
      const units = [];
      for (const k of n.kids) {
        if (!k.kids.length && leaves.length > 2) continue;   // these go in the bunch
        const kb = shape(k); const lift = (k.kids.length ? 64 + 14 * Math.log2(1 + k.size) : 58) + Math.max(0, (k.h + n.h) / 2 - H);
        k.dy = -lift; units.push({ nodes: [k], boxes: move(kb, 0, -lift), weight: k.size });
      }
      n.size = 1 + branches.reduce((a, k) => a + k.size, 0) + leaves.length;
      if (leaves.length > 2) {   // a bunch: leaves held close, taller than wide
        const rows = Math.max(2, Math.min(8, Math.ceil(Math.sqrt(leaves.length / Math.max(0.35, aspect))))); const colW = Math.max(...leaves.map((l) => l.w)) + 10;
        const cols = Math.ceil(leaves.length / rows); const boxes = []; const rowH = Math.max(...leaves.map((l) => l.h)); const lift0 = 56 + Math.max(0, (n.h - H) / 2) + (rowH - H) / 2;
        leaves.forEach((l, i) => { const c = Math.floor(i / rows), r = i % rows; l.dx = (c - (cols - 1) / 2) * colW; l.dy = -(lift0 + r * (rowH + 8)); l.bunch = true; l.size = 1; boxes.push({ x0: l.dx - l.w / 2, x1: l.dx + l.w / 2, y0: l.dy - l.h / 2, y1: l.dy + l.h / 2 }); });
        units.splice(Math.floor(units.length / 2), 0, { nodes: leaves, boxes, bunch: true, weight: leaves.length });
      }
      const span = (u) => { let a = Infinity, b = -Infinity, t = 0; for (const x of u.boxes) { a = Math.min(a, x.x0); b = Math.max(b, x.x1); t = Math.min(t, x.y0); } return { w: b - a, h: -t }; };
      for (const u of units) Object.assign(u, span(u));
      // how wide may this note's crown be? its share of the area, shaped to the wanted aspect
      const area = units.reduce((a, u) => a + u.w * u.h, 0);
      const maxW = Math.max(n.w, ...units.map((u) => u.w), Math.sqrt(area * aspect) * 1.15);
      // fill tiers: each tier as wide as allowed; heavier branches low on the trunk, lighter ones higher up
      const order = units.length > 2 ? [...units].sort((a, b) => b.weight - a.weight) : units;
      const tiers = []; let row = [], w = 0;
      for (const u of order) { if (row.length && w + u.w + GAP > maxW) { tiers.push(row); row = []; w = 0; } row.push(u); w += u.w + GAP; }
      if (row.length) tiers.push(row);
      const all = [me]; let floor = 0;   // floor: the top of everything placed so far (negative = higher)
      tiers.forEach((tier, t) => {
        // the tier's base: the first sits on the note, the next ones above what is already there
        const base = t === 0 ? 0 : floor - 26;
        // split the tier around a clear trunk: left half, trunk, right half
        const half = Math.ceil(tier.length / 2); const left = tier.slice(0, half), right = tier.slice(half);
        const packSide = (side, dir) => {
          const placed = []; let edge = (t === 0 && tiers.length === 1 && !right.length) ? null : TRUNK / 2;
          for (const u of side) {
            const b = move(u.boxes, 0, base);
            let sh;
            if (edge === null) { const x0 = Math.min(...b.map((x) => x.x0)), x1 = Math.max(...b.map((x) => x.x1)); sh = -(x0 + x1) / 2; edge = 0; }
            else if (dir > 0) { const x0 = Math.min(...b.map((x) => x.x0)); sh = placed.length ? shiftFor(placed, b, GAP, -Infinity) : edge - x0; sh = Math.max(sh, edge - x0); }
            else { const x1 = Math.max(...b.map((x) => x.x1)); const mirrored = placed.map((x) => ({ ...x, x0: -x.x1, x1: -x.x0 })); const mb = b.map((x) => ({ ...x, x0: -x.x1, x1: -x.x0 })); let m = placed.length ? shiftFor(mirrored, mb, GAP, -Infinity) : edge + x1; m = Math.max(m, edge + x1); sh = -m; }
            u.shift = sh; u.base = base; for (const x of move(b, sh, 0)) placed.push(x);
          }
          return placed;
        };
        // one lone tier with a single unit: straight up the middle
        const placedL = packSide(left, -1), placedR = packSide(right, +1);
        // with no right side, put the left side's middle over the trunk
        if (!right.length && tiers.length === 1) { const x0 = Math.min(...placedL.map((x) => x.x0)), x1 = Math.max(...placedL.map((x) => x.x1)); const c = (x0 + x1) / 2; for (const u of left) u.shift -= c; for (const x of placedL) { x.x0 -= c; x.x1 -= c; } }
        for (const u of tier) for (const k of u.nodes) { k.dx = (k.bunch ? k.dx : 0) + u.shift; k.dy += u.base; k.attach = t === 0 ? 0 : base + 10; }
        for (const x of [...placedL, ...placedR]) { all.push(x); floor = Math.min(floor, x.y0); }
      });
      return all;
    }
    function layout() {
      nodes = []; byKey = new Map();
      const tops = focusB ? [{ bid: focusB.bid, id: focusB.id }] : ctx.tops(mode, focusId);
      const width = (t) => Math.max(120, Math.min(260, t.length * 7.4 + 54));
      const trees = []; const vv = view();
      aspect = Math.max(0.45, Math.min(2.2, (vv.w / Math.max(1, vv.h - 60)) / Math.max(1, mode === 'forest' ? Math.sqrt(tops.length) * 1.3 : 0.8)));
      for (const top of tops) {
        const seen = new Set(); const before = nodes.length;
        const build = (bid, id, depth, parent, idx) => {
          const t = ctx.title(id); const n = { key: bid, id, depth, parent, kids: [], title: t, top: depth === 0, dx: 0, dy: 0 };
          // its look (shape, size, markers…) decides how much room it takes
          const st = ctx.look ? ctx.look(id, parent && parent.st, depth, idx || 0, depth === 0) : null; n.st = st;
          n.marks = st ? st.markers.length + (st.priority ? 1 : 0) + (st.progress != null && st.progress !== '' ? 1 : 0) : 0;
          const base = width(t) + n.marks * 18; const m = st && window.MCStyle ? MCStyle.measure(st.shape, base, NODE_H) : { w: base, h: NODE_H, room: base };
          n.f = st ? st.f : 1; n.bw = m.w; n.bh = m.h; n.room = m.room; n.w = m.w * n.f; n.h = m.h * n.f;
          const kids = seen.has(id) ? [] : ctx.kids(id); seen.add(id);
          n.count = kids.length; n.open = kids.length > 0 && isOpen(bid, depth);
          nodes.push(n); byKey.set(bid, n);
          if (n.open) kids.forEach((k, i) => n.kids.push(build(k.bid, k.id, depth + 1, n, i)));
          return n;
        };
        const root = build(top.bid, top.id, 0, null); root.tree = top; for (let i = before; i < nodes.length; i++) nodes[i].root = root;
        const boxes = shape(root); const x0 = Math.min(...boxes.map((b) => b.x0)), x1 = Math.max(...boxes.map((b) => b.x1)), y0 = Math.min(...boxes.map((b) => b.y0));
        trees.push({ root, boxes, w: x1 - x0, h: -y0 + root.h });
      }
      // each tree its own scale: the forest fits in about 4 screens across and 4 down
      const v = view(); const sw = Math.max(v.w, (screen && screen.width) || 0, 1280), shh = Math.max(v.h, (screen && screen.height) || 0, 800); const maxW = sw * 4, maxH = shh * 4 - 80;   // 4 × the screen
      let cap = Infinity; const total = (c) => trees.reduce((a, t) => a + Math.min(t.w, c), 0) + GAP_TREES * (trees.length - 1);
      if (mode === 'forest' && total(Infinity) > maxW) { let lo = 100, hi = Math.max(...trees.map((t) => t.w)); for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; total(m) > maxW ? (hi = m) : (lo = m); } cap = lo; }
      // Planting: the ground moves to the tree. Each tree gets its own patch of ground, at whatever height lets it sit
      // highest in the forest without touching another tree's outline, so small trees fill the gaps between big ones and
      // the forest takes the shape of the screen. Trees are planted in order, left to right, then on down.
      const scaled = trees.map((t) => {
        const sc = Math.min(1, cap / t.w, maxH / t.h); t.root.s = sc; t.sc = sc;
        t.rb = t.boxes.map((b) => ({ x0: b.x0 * sc, x1: b.x1 * sc, y0: b.y0 * sc - (t.root.h / 2 + 10) * sc, y1: b.y1 * sc - (t.root.h / 2 + 10) * sc }));
        const x0 = Math.min(...t.rb.map((b) => b.x0)); t.rb = t.rb.map((b) => ({ ...b, x0: b.x0 - x0, x1: b.x1 - x0 })); t.rootX = -x0;
        t.W = Math.max(...t.rb.map((b) => b.x1)); t.top = Math.min(...t.rb.map((b) => b.y0));
        t.rb.push({ x0: -10, x1: t.W + 10, y0: 0, y1: 16 });   // its patch of ground
        return t;
      });
      const totalArea = scaled.reduce((a, t) => a + (t.W + GAP_TREES) * (-t.top + 40), 0);
      const fieldW = mode === 'forest' ? Math.max(...scaled.map((t) => t.W), Math.sqrt(totalArea * (vv.w / Math.max(1, vv.h - 40))) * 1.05) : Infinity;
      const placed = [], grounds = [];
      const hit = (a, b) => a.x0 < b.x1 + GAP_TREES / 2 && b.x0 < a.x1 + GAP_TREES / 2 && a.y0 < b.y1 + 24 && b.y0 < a.y1 + 24;
      for (const t of scaled) {
        // candidate places: the left edge, and just right of every patch already planted
        const xs = [0, ...grounds.map((g) => g.x1 + GAP_TREES)].filter((x) => x + t.W <= fieldW || x === 0);
        let best = null;
        for (const x of xs) {
          let g = -t.top, moved = true, guard = 0;   // start with the tree's top at the very top, push down until it fits
          while (moved && guard++ < 400) { moved = false; for (const b of t.rb) { const bb = { x0: b.x0 + x, x1: b.x1 + x, y0: b.y0 + g, y1: b.y1 + g }; for (const p of placed) if (hit(bb, p)) { g = p.y1 + 24 - b.y0 + 0.5; moved = true; break; } if (moved) break; } }
          if (!best || g < best.g - 1 || (Math.abs(g - best.g) <= 1 && x < best.x)) best = { x, g };
        }
        for (const b of t.rb) placed.push({ x0: b.x0 + best.x, x1: b.x1 + best.x, y0: b.y0 + best.g, y1: b.y1 + best.g });
        grounds.push({ x0: best.x - 10, x1: best.x + t.W + 10, y: best.g, tree: t.root });
        t.root.groundY = best.g;
        const sc = t.sc; const walk = (n, x, y) => { n.x = x; n.y = y; n.s = sc; for (const k of n.kids) walk(k, x + k.dx * sc, y + k.dy * sc); };
        walk(t.root, best.x + t.rootX, best.g - (t.root.h / 2 + 10) * sc);
      }
      layout.grounds = grounds;
      return { w: Math.max(1, ...placed.map((b) => b.x1)), h: Math.max(1, ...placed.map((b) => b.y1)) };
    }

    // ---------------------------------------------------------------- drawing
    let size = { w: 1, h: 1 };
    function render(animate = true) {
      const old = new Map(nodes.map((n) => [n.key, { x: n.x, y: n.y }]));
      size = layout();
      gBound.innerHTML = gGround.innerHTML = gRoots.innerHTML = gEdges.innerHTML = gTouch.innerHTML = gLinks.innerHTML = gNodes.innerHTML = '';
      svg.setAttribute('class', svg.getAttribute('class').replace(/ ?theme-\S+/g, '') + ' theme-' + (ctx.theme ? ctx.theme() : 'forest'));
      for (const g of layout.grounds || []) { el('rect', { x: g.x0 + 6, y: g.y + 8, width: Math.max(0, g.x1 - g.x0 - 12), height: 64 * (g.tree.s || 1), rx: 14, class: 'soil' }, gGround); el('rect', { x: g.x0, y: g.y - 2, width: g.x1 - g.x0, height: 18, rx: 9, class: 'ground' }, gGround); el('path', { d: `M${g.x0 + 6},${g.y} Q${(g.x0 + g.x1) / 2},${g.y - 7} ${g.x1 - 6},${g.y}`, class: 'ground-line' }, gGround); }
      for (const n of nodes) {
        const st = n.st || {}; const shp = st.shape || 'pill';
        if (n.parent) {
          const lw = (n.bunch ? 1.3 : Math.min(11, 1.6 + 2.2 * Math.log2(1 + (n.size || 1)))) * (st.lineWidth === 'thin' ? 0.55 : st.lineWidth === 'thick' ? 1.8 : 1);
          n.edge = el('path', { class: 'br' + (n.bunch ? ' twig' : ''), 'stroke-width': lw * n.s, 'data-k': n.key }, gEdges);
          if (st.branch) n.edge.setAttribute('style', `stroke:${st.branch}`);
        }
        else n.trunk = el('path', { class: 'trunk' }, gEdges);
        const g = el('g', { class: 'n' + (n.top ? ' top ' + ctx.kind(n.id) : '') + (n.id === ctx.current() ? ' cur' : '') + (n.key === sel ? ' sel' : '') + (ctx.shared(n.id) ? ' shared' : ''), 'data-k': n.key }, gNodes);
        // the note's shape: a halo behind it shows picked / found / drop; the body carries the note's own colours
        const d = window.MCStyle ? MCStyle.path(shp, n.bw, n.bh) : `M0 0 H${n.bw} V${n.bh} H0 Z`; const tr = `translate(${-n.bw / 2},${-n.bh / 2})`;
        el('path', { d, transform: tr, class: 'halo' }, g);
        const bare = shp === 'plain' || shp === 'underline';
        const body = el('path', { d, transform: tr, class: 'body' + (bare ? ' bare' : '') }, g); if (!bare) body.setAttribute('filter', 'url(#gShadow)');
        let css = ''; if (st.fill) css += `fill:${st.fill === 'none' ? 'transparent' : st.fill};`; if (st.border) css += `stroke:${st.border};`; if (st.borderWidth) css += `stroke-width:${st.borderWidth};`;
        if (st.borderStyle === 'dashed') css += 'stroke-dasharray:7 4;'; if (st.borderStyle === 'dotted') css += 'stroke-dasharray:1.5 4;stroke-linecap:round;'; if (st.borderStyle === 'none') css += 'stroke:none;';
        if (css) body.setAttribute('style', css);
        if (shp === 'underline') { const u = el('path', { d: `M${-n.bw / 2},${n.bh / 2} H${n.bw / 2}`, class: 'uline' }, g); if (st.border || st.branch) u.setAttribute('style', `stroke:${st.border || st.branch}`); }
        // markers on the left, then the icon and the words
        const foldW = n.count ? 16 : 0; const maxCh = Math.max(4, Math.floor((n.room - n.marks * 18 - 30 - foldW) / 7.2));
        const t = n.title.length > Math.min(30, maxCh) ? n.title.slice(0, Math.min(30, maxCh) - 1) + '…' : n.title;
        const textW = Math.min(n.room, t.length * 7.2 + 22); const contentW = n.marks * 18 + textW; let x = -contentW / 2 - foldW / 2;
        const ty = 5 + ((window.MCStyle && MCStyle.SHAPE[shp]) ? MCStyle.SHAPE[shp].ty : 0) * n.bh;
        const mk = (html, tip) => { const m = el('g', { class: 'mk', transform: `translate(${x},${ty - 14})` }, g); m.innerHTML = html; const tt = el('title', {}, m); tt.textContent = tip; x += 18; };
        if (st.priority && window.MCStyle) mk(MCStyle.prioritySvg(+st.priority).replace(/<\/?svg[^>]*>/g, ''), 'Priority ' + st.priority);
        if (st.progress != null && st.progress !== '' && window.MCStyle) mk(MCStyle.progressSvg(+st.progress).replace(/<\/?svg[^>]*>/g, ''), st.progress + '% done');
        for (const sym of st.markers || []) { const m = el('text', { class: 'mk sym', x: x + 9, y: ty, 'text-anchor': 'middle' }, g); m.textContent = sym; x += 18; }
        const label = el('text', { x: x + textW / 2, y: ty, 'text-anchor': 'middle' }, g);
        label.textContent = `${ctx.icon(n.id)} ${t}`;
        let tcss = ''; if (st.ink) tcss += `fill:${st.ink};`; if (st.bold) tcss += 'font-weight:700;'; if (st.italic) tcss += 'font-style:italic;'; if (tcss) label.setAttribute('style', tcss);
        const tip = el('title', {}, g); tip.textContent = n.title + (ctx.shared(n.id) ? '\n⇄ also in another tree (where trees touch)' : '') + (n.count ? `\n${n.count} inside — ${n.open ? 'click ⊖ to fold' : 'click ⊕ to unfold'}` : '');
        if (n.count) {
          const fx = n.bw / 2 - 14 - (['decision', 'ellipse', 'circle', 'cloud', 'hexagon', 'display', 'banner'].includes(shp) ? n.bw * 0.12 : 0);
          const b = el('g', { class: 'fold', 'data-fold': n.key, transform: `translate(${fx},${ty - 5})` }, g);
          el('circle', { r: 10 }, b); const ft = el('text', { y: 4, 'text-anchor': 'middle' }, b); ft.textContent = n.open ? '−' : n.count > 99 ? '99+' : String(n.count);
        }
        // a boundary around it and everything under it
        if (st.boundary) { n.bound = el('rect', { class: 'bound', rx: 16, style: `stroke:${st.boundary};fill:${st.boundary}` }, gBound); if (st.boundaryText) { n.boundT = el('text', { class: 'bound-t', style: `fill:${st.boundary}` }, gBound); n.boundT.textContent = st.boundaryText; } }
        n.g = g;
      }
      // where trees touch: the same note shown in two places
      const byNote = new Map(); for (const n of nodes) { if (!byNote.has(n.id)) byNote.set(n.id, []); byNote.get(n.id).push(n); }
      const touches = []; for (const list of byNote.values()) for (let i = 1; i < list.length; i++) touches.push([list[0], list[i]]);
      touches.forEach(([a, b]) => { const p = el('path', { class: 'touch' }, gTouch); p._ab = [a, b]; const t = el('title', {}, p); t.textContent = `“${a.title}” is in both places: where they touch`; });
      // shared roots under the ground
      const roots = [];
      for (const n of nodes) if (n.top) for (const to of ctx.rootsOf(n.id)) { const m = nodes.find((x) => x.top && x.id === to); if (m) { const p = el('path', { class: 'root' }, gRoots); p._ab = [n, m]; const t = el('title', {}, p); t.textContent = `${n.title} grows from ${m.title}’s roots`; roots.push(p); } }
      // every tree's own roots, under its ground
      for (const n of nodes) if (n.top) { const k = 3 + Math.min(4, Math.floor(Math.log2(1 + (n.size || 1)) / 1.5)); n.rootlets = []; for (let i = 0; i < k; i++) n.rootlets.push(el('path', { class: 'rootlet' + (ctx.kind(n.id) === 'bush' ? ' bush' : '') }, gRoots)); }
      // where trees' roots meet: they share notes, are connected, or link to each other
      if (!focusB && ctx.treeLinks) {
        const tops = new Map(nodes.filter((n) => n.top).map((n) => [n.id, n]));
        for (const L of ctx.treeLinks()) {
          const a = tops.get(L.a), b = tops.get(L.b); if (!a || !b) continue; const w = L.shared.length + L.links.length;
          const p = el('path', { class: 'rootlink', 'stroke-width': Math.min(8, 1.6 + 1.5 * Math.log2(1 + w)) }, gRoots); p._ab = [a, b]; p._L = L;
          const t = el('title', {}, p); t.textContent = `${a.title} and ${b.title}: roots meet — ${L.shared.length} shared note${L.shared.length === 1 ? '' : 's'}, ${L.links.length} connection${L.links.length === 1 ? '' : 's'}. Click to see them.`;
        }
      }
      // connections made on purpose (one way → or both ways ↔): always shown
      for (const r of ctx.relLinks()) {
        const a = nodes.find((x) => x.id === r.from), b = nodes.find((x) => x.id === r.to); if (!a || !b || a === b) continue;
        const p = el('path', { class: 'rel' + (r.both ? ' both' : ''), 'marker-end': 'url(#gArrow)' }, gRel); if (r.both) p.setAttribute('marker-start', 'url(#gArrow)');
        p._ab = [a, b]; p._r = r; const t = el('title', {}, p); t.textContent = `${a.title} ${r.both ? '↔' : '→'} ${b.title}${r.label ? ' (' + r.label + ')' : ''} — click to change`;
      }
      // the tree buttons: fly to a tree
      const tlist = focusB ? ctx.tops('forest') : nodes.filter((n) => n.top).map((n) => ({ bid: n.key, id: n.id }));
      treesBar.innerHTML = tlist.map((t) => { const ti = ctx.title(t.id); return `<button data-t="${t.bid}" data-id="${t.id}" class="${focusB && focusB.bid === t.bid ? 'on' : ''}" title="${focusB ? 'Focus on ' + esc(ti) + ' instead' : 'Fly to ' + esc(ti) + ' and show all of it'}">${esc(ctx.icon(t.id))} ${esc(ti.length > 18 ? ti.slice(0, 17) + '…' : ti)}${focusB ? '' : `<i data-f="1" title="Focus on ${esc(ti)} alone">🔍</i>`}</button>`; }).join('');
      if (hits.length) for (const n of nodes) n.g.classList.toggle('hit', hits.includes(n.id));
      // animate from where things were to where they are now
      const from = new Map(); for (const n of nodes) { const o = old.get(n.key) || (n.parent && old.get(n.parent.key)) || null; from.set(n.key, o || { x: n.x, y: n.y }); }
      const frame = (t) => { for (const n of nodes) { const f = from.get(n.key); n.cx = f.x + (n.x - f.x) * t; n.cy = f.y + (n.y - f.y) * t; } place(); };
      if (animate && old.size) tween(260, frame); else frame(1);
      drawLinks();
    }
    function place() {
      for (const n of nodes) {
        n.g.setAttribute('transform', `translate(${n.cx},${n.cy}) scale(${n.s * (n.f || 1)})`);
        if (n.edge) {
          const p = n.parent; const y0 = p.cy - (p.h / 2) * p.s, y1 = n.cy + (n.h / 2) * n.s; const ay = n.attach ? p.cy + n.attach * p.s : null; const ln = (n.st && n.st.line) || 'curve';
          let d;
          if (ln === 'elbow') { const sy = ay != null ? ay : (y0 + y1) / 2; d = `M${p.cx},${y0} V${sy} H${n.cx} V${y1}`; }
          else if (ln === 'straight') d = ay != null ? `M${p.cx},${y0} L${p.cx},${ay} L${n.cx},${y1}` : `M${p.cx},${y0} L${n.cx},${y1}`;
          else if (ay != null) d = `M${p.cx},${y0} L${p.cx},${ay} C${p.cx},${(ay + y1) / 2} ${n.cx},${(ay + y1) / 2 + 8} ${n.cx},${y1}`;
          else d = `M${p.cx},${y0} C${p.cx},${(y0 + y1) / 2} ${n.cx},${(y0 + y1) / 2 + 10} ${n.cx},${y1}`;
          n.edge.setAttribute('d', d);
        }
        if (n.trunk) { n.trunk.setAttribute('d', `M${n.cx},${n.cy + (n.h / 2) * n.s} L${n.cx},${n.groundY ?? 0}`); n.trunk.setAttribute('stroke-width', 12 * n.s); }
      }
      for (const n of nodes) if (n.bound) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const st = [n];
        while (st.length) { const m = st.pop(); x0 = Math.min(x0, m.cx - (m.w / 2) * m.s); x1 = Math.max(x1, m.cx + (m.w / 2) * m.s); y0 = Math.min(y0, m.cy - (m.h / 2) * m.s); y1 = Math.max(y1, m.cy + (m.h / 2) * m.s); st.push(...m.kids); }
        const pad = 12 * n.s, top = n.boundT ? 18 * n.s : 0;
        n.bound.setAttribute('x', x0 - pad); n.bound.setAttribute('y', y0 - pad - top); n.bound.setAttribute('width', x1 - x0 + pad * 2); n.bound.setAttribute('height', y1 - y0 + pad * 2 + top);
        if (n.boundT) { n.boundT.setAttribute('x', x0 - pad + 10 * n.s); n.boundT.setAttribute('y', y0 - pad - top + 15 * n.s); n.boundT.setAttribute('font-size', 13 * n.s); }
      }
      for (const p of gTouch.children) { const [a, b] = p._ab; const top = Math.min(a.cy, b.cy) - 60 - Math.abs(a.cx - b.cx) * 0.08; p.setAttribute('d', `M${a.cx},${a.cy - (a.h / 2) * a.s} C${a.cx},${top} ${b.cx},${top} ${b.cx},${b.cy - (b.h / 2) * b.s}`); }
      for (const n of nodes) if (n.rootlets) {
        const s = n.s || 1, gy = (n.groundY ?? 0) + 8, k = n.rootlets.length, spread = (16 + 9 * k) * s;
        n.rootlets.forEach((p, i) => { const f = k > 1 ? i / (k - 1) - 0.5 : 0; const dx = f * 2 * spread, dep = (26 + 22 * (1 - Math.abs(f) * 1.4) + (i % 2) * 8) * s;
          p.setAttribute('d', `M${n.cx + f * 6 * s},${gy} C${n.cx + dx * 0.15},${gy + dep * 0.55} ${n.cx + dx * 0.75},${gy + dep * 0.55} ${n.cx + dx},${gy + dep}`); p.setAttribute('stroke-width', (Math.abs(f) < 0.2 ? 3.4 : 2.2) * s); });
      }
      for (const p of gRoots.querySelectorAll('.rootlink')) {
        const [a, b] = p._ab; const ga = (a.groundY ?? 0) + 14 * (a.s || 1), gb = (b.groundY ?? 0) + 14 * (b.s || 1); const dir = b.cx > a.cx ? 1 : -1;
        const d = Math.max(ga, gb) + 34 + Math.min(160, Math.abs(a.cx - b.cx) * 0.06 + Math.abs(ga - gb) * 0.3);
        const x1 = a.cx + dir * 14 * (a.s || 1), x2 = b.cx - dir * 14 * (b.s || 1);
        p.setAttribute('d', `M${x1},${ga} C${x1 + dir * 40},${d} ${x2 - dir * 40},${d} ${x2},${gb}`);
      }
      for (const p of gRoots.querySelectorAll('.root')) { const [a, b] = p._ab; const ga = (a.groundY ?? 0) + 6, gb = (b.groundY ?? 0) + 6; const d = Math.max(ga, gb) + 26 + Math.abs(a.cx - b.cx) * 0.05; p.setAttribute('d', `M${a.cx},${ga} C${a.cx},${d} ${b.cx},${d} ${b.cx},${gb}`); }
      for (const p of gRel.children) { const [a, b] = p._ab; const e = edgePts(a, b); const mx = (e.x1 + e.x2) / 2, my = (e.y1 + e.y2) / 2 - Math.min(80, Math.abs(e.x2 - e.x1) * 0.15) - 20; p.setAttribute('d', `M${e.x1},${e.y1} Q${mx},${my} ${e.x2},${e.y2}`); }
      for (const p of gLinks.children) { const [a, b] = p._ab; p.setAttribute('d', `M${a.cx},${a.cy} Q${(a.cx + b.cx) / 2},${Math.min(a.cy, b.cy) - 50} ${b.cx},${b.cy}`); }
    }
    // where a line meets a note: on the edge of its box, not its middle
    function edgePts(a, b) {
      const clip = (n, ox, oy) => { const dx = ox - n.cx, dy = oy - n.cy; const sx = dx ? ((n.w / 2) * n.s + 3) / Math.abs(dx) : 1e9, sy = dy ? ((n.h / 2) * n.s + 3) / Math.abs(dy) : 1e9; const t = Math.min(sx, sy, 1); return { x: n.cx + dx * t, y: n.cy + dy * t }; };
      const p = clip(a, b.cx, b.cy), q = clip(b, a.cx, a.cy); return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
    }
    // links written in notes: only for the selected or hovered note, so the picture stays calm
    function drawLinks(key) {
      gLinks.innerHTML = ''; const n = byKey.get(key || sel); if (!n) return;
      const out = ctx.links(n.id), inn = ctx.backlinks(n.id);
      for (const id of [...out, ...inn]) { const m = nodes.find((x) => x.id === id); if (m && m !== n) { const p = el('path', { class: 'link' }, gLinks); p._ab = [n, m]; } }
      place();
    }
    function tween(ms, f) { const t0 = performance.now(); const step = () => { const t = Math.min(1, (performance.now() - t0) / ms); f(1 - Math.pow(1 - t, 3)); if (t < 1) setTimeout(step, 16); }; step(); }

    // ---------------------------------------------------------------- the camera
    function applyCam() { cam.setAttribute('transform', `translate(${camera.x},${camera.y}) scale(${camera.k})`); svg.classList.toggle('far', camera.k < 0.5); svg.classList.toggle('very-far', camera.k < 0.28); moveCard(); zoomEl.value = Math.round(camera.k * 100); pctEl.textContent = Math.round(camera.k * 100) + '%'; }
    function flyTo(target, ms = 380) { const a = { ...camera }; tween(ms, (t) => { camera = { x: a.x + (target.x - a.x) * t, y: a.y + (target.y - a.y) * t, k: a.k + (target.k - a.k) * t }; applyCam(); }); }
    const view = () => ({ w: svg.clientWidth || 900, h: svg.clientHeight || 600 });
    function fit(ms, list) {
      list = list || nodes; if (!list.length) return; const { w, h } = view();
      const xs = list.map((n) => n.x), ys = list.map((n) => n.y);
      const x0 = Math.min(...list.map((n) => n.x - (n.w / 2) * (n.s || 1))) - 24, x1 = Math.max(...list.map((n) => n.x + (n.w / 2) * (n.s || 1))) + 24, y0 = Math.min(...list.map((n) => n.y - (n.h / 2) * (n.s || 1))) - 30, y1 = Math.max(...list.map((n) => n.root && n.root.groundY != null ? n.root.groundY + (focusB ? 70 : 90) * (n.root.s || 1) : n.y + 50));
      // room for the toolbar above and the tree buttons below (measured: the buttons wrap on narrow screens)
      const wr = wrap.getBoundingClientRect(); const stn = wrap.querySelector('.mcs-stencil:not(.min)');
      const LEFT = stn ? stn.getBoundingClientRect().right - wr.left + 6 : 0;
      // the tree buttons sit at the top right on wide screens and along the bottom on narrow ones
      const tb = treesBar.offsetHeight ? treesBar.getBoundingClientRect() : null; const tbLow = tb && tb.top - wr.top > wr.height / 2;
      const TOP = Math.max(20, tools.getBoundingClientRect().bottom - wr.top + 8, tb && !tbLow ? tb.bottom - wr.top + 8 : 0);
      const BOTTOM = Math.max(20, tbLow ? wr.bottom - tb.top + 8 : 20);
      const k = Math.max(0.15, Math.min(1.3, Math.min((w - LEFT) / (x1 - x0), (h - TOP - BOTTOM) / (y1 - y0))));
      // the ground sits near the bottom edge when everything fits, so the trees get the room
      const t = { k, x: LEFT + (w - LEFT) / 2 - ((x0 + x1) / 2) * k, y: TOP + (h - TOP - BOTTOM) / 2 - ((y0 + y1) / 2) * k };
      ms === 0 ? ((camera = t), applyCam()) : flyTo(t, ms);
    }
    function flyToNode(n, k) { const { w, h } = view(); k = k || Math.max(camera.k, 1.1 / (n.s || 1)); flyTo({ k, x: w / 2 - n.x * k, y: h / 2 - n.y * k }); }
    function zoomAt(px, py, f) { const k = Math.max(0.12, Math.min(3, camera.k * f)); camera = { k, x: px - (px - camera.x) * (k / camera.k), y: py - (py - camera.y) * (k / camera.k) }; applyCam(); }
    const local = (e) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const world = (p) => ({ x: (p.x - camera.x) / camera.k, y: (p.y - camera.y) / camera.k });

    svg.addEventListener('wheel', (e) => { e.preventDefault(); const p = local(e); zoomAt(p.x, p.y, Math.exp(-(e.deltaMode ? e.deltaY * 33 : e.deltaY) * 0.0015)); hint.classList.add('gone'); }, { passive: false });

    // pointer: pan on the ground, drag notes, pinch with two fingers
    const pts = new Map(); let pan = null, drag = null, pinch = null, downAt = null;
    svg.addEventListener('pointerdown', (e) => {
      svg.focus({ preventScroll: true }); pts.set(e.pointerId, local(e));
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: camera.k }; pan = drag = null; return; }
      const g = e.target.closest('g.n'); downAt = { ...local(e), t: Date.now(), target: e.target };
      if (g && !e.target.closest('.fold')) drag = { n: byKey.get(g.dataset.k), start: local(e), moved: false, pid: e.pointerId };
      else if (!g) pan = { start: local(e), cam: { ...camera } };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) { hover(e); return; }
      pts.set(e.pointerId, local(e));
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.k * d) / pinch.d / camera.k); return; }
      const p = local(e);
      if (pan) { camera = { ...pan.cam, x: pan.cam.x + p.x - pan.start.x, y: pan.cam.y + p.y - pan.start.y }; applyCam(); svg.classList.add('panning'); hint.classList.add('gone'); return; }
      if (drag && drag.n && (e.shiftKey || drag.link)) {
        if (!drag.link && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 6) return;
        drag.link = true; drag.moved = true; card.hidden = true; const w = world(p); const a = drag.n;
        gTemp.innerHTML = `<path class="rel temp" d="M${a.cx},${a.cy} L${w.x},${w.y}" marker-end="url(#gArrow)"/>`;
        const under = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest && x.closest('g.n')).find((g) => g && g !== a.g);
        for (const g of gNodes.querySelectorAll('.drop')) g.classList.remove('drop');
        drag.target = under ? byKey.get(under.dataset.k) : null; if (drag.target && drag.target.id !== a.id) { under.classList.add('drop'); dragTip(e, `🔗 Connect to “${drag.target.title}”`, true); } else { drag.target = null; dragTip(e, '🔗 Drop on the note to connect to', true); }
        return;
      }
      if (drag && drag.n && !drag.n.top) {
        if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 6) return;
        if (!drag.moved) { drag.moved = true; svg.classList.add('dragging'); drag.n.g.classList.add('ghost'); card.hidden = true; }
        const w = world(p); drag.n.g.setAttribute('transform', `translate(${w.x},${w.y})`);
        const under = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest && x.closest('g.n')).find((g) => g && g !== drag.n.g);
        for (const g of gNodes.querySelectorAll('.drop')) g.classList.remove('drop');
        drag.target = under ? byKey.get(under.dataset.k) : null;
        if (drag.target && ctx.canDrop(drag.n.key, drag.target.id)) { under.classList.add('drop'); drag.how = ctx.dropKind(drag.n.key, drag.target.id, e.ctrlKey || e.metaKey || e.altKey); dragTip(e, drag.how === 'also' ? `⇄ Also put in “${drag.target.title}”` : `↪ Move into “${drag.target.title}”`); }
        else { drag.target = null; dragTip(null); }
      }
    });
    const end = (e) => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      svg.classList.remove('panning', 'dragging'); dragTip(null);
      if (drag && drag.link) { const { n, target } = drag; drag = null; gTemp.innerHTML = ''; for (const g of gNodes.querySelectorAll('.drop')) g.classList.remove('drop'); if (target) choose(n, target, e); return; }
      if (drag && drag.moved) {
        const { n, target, how } = drag; drag = null; for (const g of gNodes.querySelectorAll('.drop')) g.classList.remove('drop');
        if (target) { if (how === 'also') ctx.alsoPut(n.id, target.id); else ctx.move(n.key, target.id); opened.add(target.key); shut.delete(target.key); saveOpen(); }
        render(); return;
      }
      const wasPan = pan && downAt && Math.hypot(local(e).x - downAt.x, local(e).y - downAt.y) > 4; pan = null;
      if (wasPan) return;
      const tgt = (downAt && downAt.target) || e.target;
      const f = tgt.closest && tgt.closest('.fold');
      if (f && e.type === 'pointerup') { toggle(f.dataset.fold); drag = null; return; }
      if (drag && e.type === 'pointerup' && connectFrom) { const a = byKey.get(connectFrom); connectMode(null); if (a && a.id !== drag.n.id) choose(a, drag.n, e); }
      else if (drag && e.type === 'pointerup') { select(drag.n.key); }
      else if (!drag && e.type === 'pointerup' && !(tgt.closest && tgt.closest('g.n'))) select(null);
      drag = null;
    };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pan = drag = pinch = null; svg.classList.remove('panning', 'dragging'); render(false); });
    svg.addEventListener('dblclick', (e) => { const g = e.target.closest('g.n'); if (!g || e.target.closest('.fold')) { if (!g) { const p = local(e); zoomAt(p.x, p.y, 1.6); } return; } const n = byKey.get(g.dataset.k); if (n.count && !n.open) toggle(n.key, true); flyToNode(byKey.get(g.dataset.k) || n, Math.max(1.2, camera.k)); });
    let tipEl = null;
    function dragTip(e, text, plain) { if (!e) { tipEl && tipEl.remove(); tipEl = null; return; } if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'mc-grove-drag'; document.body.append(tipEl); } tipEl.textContent = text + (plain ? '' : '  (Ctrl: also put there · Shift: connect instead)'); tipEl.style.left = e.clientX + 14 + 'px'; tipEl.style.top = e.clientY + 16 + 'px'; }

    // hover: light up the path to the ground and everything it touches
    let hovered = null;
    function hover(e) {
      const g = e.target.closest && e.target.closest('g.n'); const k = g ? g.dataset.k : null; if (k === hovered) return; hovered = k;
      svg.classList.toggle('lit', !!k); for (const x of cam.querySelectorAll('.on')) x.classList.remove('on');
      if (!k) { drawLinks(); return; }
      let n = byKey.get(k); const id = n.id;
      for (let m = n; m; m = m.parent) { m.g.classList.add('on'); m.edge && m.edge.classList.add('on'); m.trunk && m.trunk.classList.add('on'); }
      for (const c of n.kids) { c.g.classList.add('on'); c.edge && c.edge.classList.add('on'); }
      for (const m of nodes) if (m.id === id) m.g.classList.add('on');
      for (const p of gTouch.children) if (p._ab[0].id === id) p.classList.add('on');
      for (const p of gRoots.querySelectorAll('.rootlink')) if (p._ab.includes(n.root)) { p.classList.add('on'); for (const t of p._ab) t.g.classList.add('on'); }
      drawLinks(k); for (const p of gLinks.children) { p.classList.add('on'); p._ab[1].g.classList.add('on'); }
    }
    svg.addEventListener('pointerleave', () => { hovered = null; svg.classList.remove('lit'); for (const x of cam.querySelectorAll('.on')) x.classList.remove('on'); drawLinks(); });

    // ---------------------------------------------------------------- connecting
    function choose(a, b, e) {
      const r = wrap.getBoundingClientRect();
      chooser.innerHTML = `<b>Connect</b><p>${esc(a.title)} <span class="dim">and</span> ${esc(b.title)}</p><div class="acts"><button data-c="one" title="${esc(a.title)} points to ${esc(b.title)}">→ One way</button><button data-c="both" title="Each points to the other">↔ Both ways</button><button data-c="back" title="${esc(b.title)} points to ${esc(a.title)}">← The other way</button><button data-c="x">Cancel</button></div><input class="lbl" placeholder="What connects them? (optional: “inspired”, “needs”…)">`;
      chooser.hidden = false; chooser.style.left = Math.min(r.width - 320, e.clientX - r.left + 10) + 'px'; chooser.style.top = Math.min(r.height - 160, e.clientY - r.top + 10) + 'px';
      chooser.onclick = (ev) => { const c = ev.target.dataset.c; if (!c) return; chooser.hidden = true; if (c === 'x') return; const label = chooser.querySelector('.lbl').value.trim();
        if (c === 'back') ctx.connect(b.id, a.id, false, label); else ctx.connect(a.id, b.id, c === 'both', label); render(false); };
    }
    gRoots.addEventListener('pointerdown', (e) => { if (e.target.closest('.rootlink')) e.stopPropagation(); });
    gRoots.addEventListener('click', (e) => {
      const p = e.target.closest('.rootlink'); if (!p) return; const [a, b] = p._ab, L = p._L; const r = wrap.getBoundingClientRect();
      const nb = (id) => `<button data-peek="${id}" title="Peek at it">${esc(ctx.icon(id))} ${esc(ctx.title(id))}</button>`;
      chooser.innerHTML = `<b>${esc(ctx.icon(a.id))} ${esc(a.title)} ⇄ ${esc(ctx.icon(b.id))} ${esc(b.title)}</b><p class="dim">Their roots meet here.</p>` +
        (L.shared.length ? `<div class="fl-h">In both (${L.shared.length})</div><div class="acts">${L.shared.slice(0, 12).map(nb).join('')}${L.shared.length > 12 ? `<span class="dim">+${L.shared.length - 12} more</span>` : ''}</div>` : '') +
        (L.links.length ? `<div class="fl-h">Connections (${L.links.length})</div><div class="acts">${L.links.slice(0, 10).map(([x, y]) => `<button data-peek="${x}" title="Peek at ${esc(ctx.title(x))}">${esc(ctx.title(x))} → ${esc(ctx.title(y))}</button>`).join('')}${L.links.length > 10 ? `<span class="dim">+${L.links.length - 10} more</span>` : ''}</div>` : '') +
        `<div class="acts"><button data-fa="1">🔍 Focus on ${esc(a.title)}</button><button data-fb2="1">🔍 Focus on ${esc(b.title)}</button><button data-fc="1">Close</button></div>`;
      chooser.hidden = false; chooser.style.left = Math.max(8, Math.min(r.width - 320, e.clientX - r.left + 10)) + 'px'; chooser.style.top = Math.max(8, Math.min(r.height - 220, e.clientY - r.top - 120)) + 'px';
      chooser.onclick = (ev) => { const x = ev.target.closest('button'); if (!x) return; const d = x.dataset; if (d.peek) { ctx.peek && ctx.peek(d.peek); return; } chooser.hidden = true; if (d.fa) focusOn(a.key, a.id); if (d.fb2) focusOn(b.key, b.id); };
    });
    gRel.addEventListener('pointerdown', (e) => e.stopPropagation());
    gRel.addEventListener('click', (e) => {
      const p = e.target.closest('path.rel'); if (!p) return; const { from, to, both } = p._r; const [a, b] = p._ab; const r = wrap.getBoundingClientRect();
      chooser.innerHTML = `<b>${esc(a.title)} ${both ? '↔' : '→'} ${esc(b.title)}</b><div class="acts">${both ? '<button data-c="one">→ Make it one way</button>' : '<button data-c="both">↔ Make it both ways</button><button data-c="flip">⇄ Turn it around</button>'}<button data-c="go">◎ Fly to the other end</button><button data-c="del" class="danger">✂ Remove</button><button data-c="x">Close</button></div>`;
      chooser.hidden = false; chooser.style.left = Math.min(r.width - 320, e.clientX - r.left + 10) + 'px'; chooser.style.top = Math.min(r.height - 140, e.clientY - r.top + 10) + 'px';
      chooser.onclick = (ev) => { const c = ev.target.dataset.c; if (!c) return; chooser.hidden = true;
        if (c === 'both') ctx.connect(from, to, true); if (c === 'one') { ctx.unlink(from, to); ctx.connect(from, to, false); }
        if (c === 'flip') { ctx.unlink(from, to); ctx.connect(to, from, false); } if (c === 'del') ctx.unlink(from, to);
        if (c === 'go') { flyToNode(b); select(b.key); return; } if (c !== 'x') render(false); };
    });
    function connectMode(key) { connectFrom = key; svg.classList.toggle('connecting', !!key); hint.classList.remove('gone'); hint.textContent = key ? `🔗 Click the note to connect “${byKey.get(key).title}” to (Esc to stop)` : 'Wheel: zoom · drag: move around · Shift-drag: connect · double-click: fly in'; if (key) card.hidden = true; }

    // ---------------------------------------------------------------- finding
    const findBox = tools.querySelector('.find'), hitsEl = tools.querySelector('.hits');
    function find(q) {
      q = q.trim(); hits = q ? ctx.find(q) : []; hitAt = -1;
      if (hits.length) { for (const id of hits) for (const path of ctx.pathsTo(id)) for (const k of path.slice(0, -1)) { opened.add(k); shut.delete(k); } saveOpen(); }
      svg.classList.toggle('finding', hits.length > 0); render(false);
      const shown = nodes.filter((n) => hits.includes(n.id)); hitsEl.textContent = q ? `${shown.length} found` : '';
      if (shown.length > 1) fit(400, shown); else if (shown.length === 1) { select(shown[0].key); flyToNode(shown[0], Math.max(1, camera.k)); }
    }
    let findT = 0; findBox.addEventListener('input', () => { clearTimeout(findT); findT = setTimeout(() => find(findBox.value), 250); });
    findBox.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { findBox.value = ''; find(''); svg.focus(); }
      if (e.key === 'Enter') { const shown = nodes.filter((n) => hits.includes(n.id)); if (!shown.length) return; hitAt = (hitAt + 1) % shown.length; select(shown[hitAt].key); flyToNode(shown[hitAt], Math.max(1, camera.k)); hitsEl.textContent = `${hitAt + 1} of ${shown.length}`; }
      e.stopPropagation();
    });
    treesBar.addEventListener('click', (e) => { const b = e.target.closest('button[data-t]'); if (!b) return; if (focusB || e.target.closest('[data-f]')) return focusOn(b.dataset.t, b.dataset.id); const top = byKey.get(b.dataset.t); const list = nodes.filter((n) => n.root === top); select(null); fit(450, list); });

    // ---------------------------------------------------------------- folding, selecting, the card
    function toggle(key, open) {
      const n = byKey.get(key); if (!n) return; const want = open ?? !n.open;
      if (want) { opened.add(key); shut.delete(key); } else { shut.add(key); opened.delete(key); }
      saveOpen(); render();
    }
    function select(key) {
      sel = key; for (const g of gNodes.querySelectorAll('.sel')) g.classList.remove('sel');
      const n = byKey.get(key); if (ctx.picked) ctx.picked(n ? { id: n.id, bid: n.key } : null);
      if (!n) { card.hidden = true; drawLinks(); return; }
      n.g.classList.add('sel'); drawLinks();
      const acts = ctx.actions(n.key, n.id).concat([['🔗 Connect to…', () => connectMode(n.key), 'Then click the note to connect it to (or Shift-drag from this note)'], ['◎ Center', () => flyToNode(n), 'Fly to this note'], ['🔍 Focus', () => focusOn(n.key, n.id), 'Show only this branch: everything else steps aside (B)']]);
      const FMT = [['shape', '⬭', 'Shape'], ['fill', '🪣', 'Fill colour'], ['border', '▭', 'Outline: colour, width, dashes'], ['ink', 'A', 'Text: colour, size, bold, italic'], ['icon', '🙂', 'Icon'], ['marker', '🚩', 'Markers: priority, progress, symbols'], ['branch', '🌿', 'Branch: colour and line, for it and all under it'], ['boundary', '⬚', 'A boundary around it and all under it'], ['quick', '✨', 'Quick styles']];
      card.innerHTML = (window.MCStyle ? `<div class="fmt" role="toolbar" aria-label="Format">${FMT.map(([k, i, t]) => `<button data-fmt="${k}" data-gallery="1" title="${t}">${i}</button>`).join('')}<button data-fmt="pane" title="Format pane: everything in one place">🎨</button></div>` : '') + `<b>${esc(ctx.icon(n.id))} ${esc(n.title)}</b><p>${esc(ctx.snippet(n.id)) || '<i>Empty: open it to write.</i>'}</p><small>${esc(ctx.where(n.key))}</small><div class="acts">${acts.map((a, i) => `<button data-a="${i}" title="${esc(a[2] || '')}">${esc(a[0])}</button>`).join('')}</div>`;
      card.onclick = (e) => { const f = e.target.closest('button[data-fmt]'); if (f) { if (f.dataset.fmt === 'pane') MCStyle.showPane(true); else MCStyle.menu(f.dataset.fmt, f); return; } const b = e.target.closest('button[data-a]'); if (b) { acts[+b.dataset.a][1](); } };
      card.hidden = false; moveCard();
    }
    function moveCard() {
      const n = byKey.get(sel); if (!n || card.hidden) return; const { w, h } = view();
      let x = camera.x + n.cx * camera.k + (n.w / 2) * n.s * camera.k + 12, y = camera.y + n.cy * camera.k - 20;
      if (x + 300 > w) x = camera.x + n.cx * camera.k - (n.w / 2) * n.s * camera.k - 312;
      card.style.left = Math.max(8, Math.min(w - 308, x)) + 'px'; card.style.top = Math.max(48, Math.min(h - 170, y)) + 'px';
    }

    // keyboard: walk the tree like the outline
    svg.addEventListener('keydown', (e) => {
      const n = byKey.get(sel); const { w, h } = view();
      if ((e.ctrlKey || e.metaKey) && window.MCStyle) {
        const k = e.key.toLowerCase();
        if (e.shiftKey && k === 'c') { e.preventDefault(); MCStyle.copyStyle(); return; }
        if (e.shiftKey && k === 'v') { e.preventDefault(); MCStyle.pasteStyle(); return; }
      }
      if (e.key === 'Escape') { if (!sel && !connectFrom && focusB) { unfocus(); e.preventDefault(); return; } connectMode(null); chooser.hidden = true; select(null); }
      else if ((e.key === 'b' || e.key === 'B') && n && !e.ctrlKey && !e.metaKey) focusOn(n.key, n.id);
      else if ((e.key === 't' || e.key === 'T') && n && !e.ctrlKey && !e.metaKey) focusTree(n.key, n.id);
      else if (e.key === '+' || e.key === '=') zoomAt(w / 2, h / 2, 1.25);
      else if (e.key === '-' || e.key === '_') zoomAt(w / 2, h / 2, 0.8);
      else if (e.key === '0') fit();
      else if ((e.key === 'f' || e.key === 'F') && n) flyToNode(n);
      else if (e.key === 'Enter' && n) ctx.open(n.key, n.id);
      else if (e.key === ' ' && n) { e.preventDefault(); if (n.count) toggle(n.key); }
      else if (e.key.startsWith('Arrow')) {
        e.preventDefault(); if (!n) { select(nodes[0] && nodes[0].key); return; }
        let m = null;
        if (e.key === 'ArrowDown') m = n.parent;
        else if (e.key === 'ArrowUp') { if (n.count && !n.open) { toggle(n.key, true); m = byKey.get(n.key).kids[0]; } else m = n.kids[Math.floor(n.kids.length / 2)]; }
        else { const row = nodes.filter((x) => x.depth === n.depth).sort((a, b) => a.x - b.x); const i = row.indexOf(n); m = row[i + (e.key === 'ArrowRight' ? 1 : -1)]; }
        if (m) { select(m.key); const sx = camera.x + m.x * camera.k, sy = camera.y + m.y * camera.k; if (sx < 80 || sx > w - 80 || sy < 60 || sy > h - 60) flyToNode(m, camera.k); }
      } else return;
      e.preventDefault();
    });

    tools.addEventListener('click', (e) => {
      const z = e.target.closest('button') && e.target.closest('button').dataset.z; const { w, h } = view();
      if (z === 'up') return focusUp(); if (z === 'unfocus') return unfocus(); if (z === 'focusmenu') return focusMenu(e.target.closest('button'));
      if (z === 'in') zoomAt(w / 2, h / 2, 1.3); if (z === 'out') zoomAt(w / 2, h / 2, 1 / 1.3); if (z === 'fit') fit();
      if (z === 'me') { const n = byKey.get(sel) || nodes.find((x) => x.id === ctx.current()); if (n) { select(n.key); flyToNode(n); } }
      if (z === 'more') { const deepest = Math.max(0, ...nodes.filter((n) => n.open || !n.count).map((n) => n.depth)); for (const n of nodes) if (n.count && !n.open && n.depth <= deepest) { opened.add(n.key); shut.delete(n.key); } saveOpen(); render(); setTimeout(() => fit(), 280); }
      if (z === 'less') { for (const n of nodes) if (n.depth >= 1) { shut.add(n.key); opened.delete(n.key); } saveOpen(); render(); setTimeout(() => fit(), 280); }
    });
    new ResizeObserver(() => moveCard()).observe(wrap);
    addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !focusB || !wrap.offsetParent || document.activeElement === svg) return; const a = document.activeElement; if (a && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName)) && !wrap.contains(a)) return; if (!chooser.hidden) { chooser.hidden = true; return; } if (document.querySelector('.mcs-pop')) return; unfocus(); });

    return {
      show(m, focus) {
        const again = m === mode && focus === focusId && fitted; if (!again && focusB) { focusB = null; drawFocus(); } mode = m; focusId = focus; render(again);
        if (!again) { fitted = true; fit(0); const cur = nodes.find((n) => n.id === ctx.current()); if (cur && m === 'tree' && cur.depth > 1) { select(cur.key); flyToNode(cur, Math.max(0.9, camera.k)); } }
      },
      refresh() { render(); if (sel && !byKey.get(sel)) select(null); else if (sel) select(sel); },
      fit, select,
      focus: focusOn, focusTree, focusMenu, unfocus, focused: () => focusB && focusB.bid,
      unfold(key) { opened.add(key); shut.delete(key); saveOpen(); },
      // from another view (the Library): open the way down to one branch, light it, fly to it
      reveal(bid) {
        const St = window.MCStore; let b = St && St.branches.get(bid), g = 0;
        while (b && b.parent !== 'root' && g++ < 60) { const up = St.placesOf(b.parent)[0]; if (!up) break; opened.add(up.id); shut.delete(up.id); b = up; }
        saveOpen(); render(false); const n = byKey.get(bid); if (n) { select(n.key); flyToNode(n, Math.max(0.9, camera.k)); }
      },
    };
  }
  window.MCGrove = { mount: (wrap, ctx) => Grove(wrap, ctx) };
})();
