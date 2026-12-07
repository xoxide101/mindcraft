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
    defs.innerHTML = '<filter id="gShadow" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.6" flood-opacity=".18"/></filter><marker id="gArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="#c2410c"/></marker>';
    const cam = el('g', { class: 'cam' }, svg);
    const gGround = el('g', {}, cam), gRoots = el('g', {}, cam), gEdges = el('g', {}, cam), gTouch = el('g', {}, cam), gRel = el('g', {}, cam), gTemp = el('g', {}, cam), gLinks = el('g', {}, cam), gNodes = el('g', {}, cam);
    const tools = document.createElement('div'); tools.className = 'mc-grove-tools';
    tools.innerHTML = `<button data-z="in" title="Zoom in (+)">＋</button><button data-z="out" title="Zoom out (−)">－</button><button data-z="fit" title="Show everything (0)">⤢ All</button><button data-z="me" title="Fly to the selected note (F)">◎</button><span class="sep"></span><button data-z="more" title="Unfold one more level everywhere">⊕ Unfold</button><button data-z="less" title="Fold back to the first levels">⊖ Fold</button><span class="sep"></span><input class="find" type="search" placeholder="Find in the forest…" title="Lights up every note that matches, even folded ones; Enter flies to the next"><span class="hits"></span>`;
    const treesBar = document.createElement('div'); treesBar.className = 'mc-grove-trees'; wrap.append(treesBar);
    const chooser = document.createElement('div'); chooser.className = 'mc-grove-card mc-grove-choose'; chooser.hidden = true; wrap.append(chooser);
    wrap.append(tools);
    const card = document.createElement('div'); card.className = 'mc-grove-card'; card.hidden = true; wrap.append(card);
    const hint = document.createElement('div'); hint.className = 'mc-grove-hint';
    hint.textContent = 'Wheel: zoom · drag the ground: move around · click: select · double-click: fly in · drag a note onto another: move it · Shift-drag: connect'; wrap.append(hint);

    let connectFrom = null, hits = [], hitAt = -1;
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
      const me = { x0: -n.w / 2, x1: n.w / 2, y0: -H / 2, y1: H / 2 };
      n.attach = 0;
      if (!n.kids.length) { n.size = 1; return [me]; }
      const branches = n.kids.filter((k) => k.kids.length), leaves = n.kids.filter((k) => !k.kids.length);
      n.size = 1 + branches.reduce((a, k) => a + 0, 0);
      const units = [];
      for (const k of n.kids) {
        if (!k.kids.length && leaves.length > 2) continue;   // these go in the bunch
        const kb = shape(k); const lift = k.kids.length ? 64 + 14 * Math.log2(1 + k.size) : 58;
        k.dy = -lift; units.push({ nodes: [k], boxes: move(kb, 0, -lift), weight: k.size });
      }
      n.size = 1 + branches.reduce((a, k) => a + k.size, 0) + leaves.length;
      if (leaves.length > 2) {   // a bunch: leaves held close, taller than wide
        const rows = Math.max(2, Math.min(8, Math.ceil(Math.sqrt(leaves.length / Math.max(0.35, aspect))))); const colW = Math.max(...leaves.map((l) => l.w)) + 10;
        const cols = Math.ceil(leaves.length / rows); const boxes = [];
        leaves.forEach((l, i) => { const c = Math.floor(i / rows), r = i % rows; l.dx = (c - (cols - 1) / 2) * colW; l.dy = -(56 + r * (H + 8)); l.bunch = true; l.size = 1; boxes.push({ x0: l.dx - l.w / 2, x1: l.dx + l.w / 2, y0: l.dy - H / 2, y1: l.dy + H / 2 }); });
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
      const tops = ctx.tops(mode, focusId);
      const width = (t) => Math.max(120, Math.min(260, t.length * 7.4 + 54));
      const trees = []; const vv = view();
      aspect = Math.max(0.45, Math.min(2.2, (vv.w / Math.max(1, vv.h - 60)) / Math.max(1, mode === 'forest' ? Math.sqrt(tops.length) * 1.3 : 0.8)));
      for (const top of tops) {
        const seen = new Set(); const before = nodes.length;
        const build = (bid, id, depth, parent) => {
          const t = ctx.title(id); const n = { key: bid, id, depth, parent, kids: [], w: width(t), title: t, top: depth === 0, dx: 0, dy: 0 };
          const kids = seen.has(id) ? [] : ctx.kids(id); seen.add(id);
          n.count = kids.length; n.open = kids.length > 0 && isOpen(bid, depth);
          nodes.push(n); byKey.set(bid, n);
          if (n.open) for (const k of kids) n.kids.push(build(k.bid, k.id, depth + 1, n));
          return n;
        };
        const root = build(top.bid, top.id, 0, null); root.tree = top; for (let i = before; i < nodes.length; i++) nodes[i].root = root;
        const boxes = shape(root); const x0 = Math.min(...boxes.map((b) => b.x0)), x1 = Math.max(...boxes.map((b) => b.x1)), y0 = Math.min(...boxes.map((b) => b.y0));
        trees.push({ root, boxes, w: x1 - x0, h: -y0 + H });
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
        t.rb = t.boxes.map((b) => ({ x0: b.x0 * sc, x1: b.x1 * sc, y0: b.y0 * sc - (H / 2 + 10) * sc, y1: b.y1 * sc - (H / 2 + 10) * sc }));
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
        walk(t.root, best.x + t.rootX, best.g - (H / 2 + 10) * sc);
      }
      layout.grounds = grounds;
      return { w: Math.max(1, ...placed.map((b) => b.x1)), h: Math.max(1, ...placed.map((b) => b.y1)) };
    }

    // ---------------------------------------------------------------- drawing
    let size = { w: 1, h: 1 };
    function render(animate = true) {
      const old = new Map(nodes.map((n) => [n.key, { x: n.x, y: n.y }]));
      size = layout();
      gGround.innerHTML = gRoots.innerHTML = gEdges.innerHTML = gTouch.innerHTML = gLinks.innerHTML = gNodes.innerHTML = '';
      for (const g of layout.grounds || []) { el('rect', { x: g.x0, y: g.y - 2, width: g.x1 - g.x0, height: 18, rx: 9, class: 'ground' }, gGround); el('path', { d: `M${g.x0 + 6},${g.y} Q${(g.x0 + g.x1) / 2},${g.y - 7} ${g.x1 - 6},${g.y}`, class: 'ground-line' }, gGround); }
      for (const n of nodes) {
        if (n.parent) n.edge = el('path', { class: 'br' + (n.bunch ? ' twig' : ''), 'stroke-width': (n.bunch ? 1.3 : Math.min(11, 1.6 + 2.2 * Math.log2(1 + (n.size || 1)))) * n.s, 'data-k': n.key }, gEdges);
        else n.trunk = el('path', { class: 'trunk' }, gEdges);
        const g = el('g', { class: 'n' + (n.top ? ' top ' + ctx.kind(n.id) : '') + (n.id === ctx.current() ? ' cur' : '') + (n.key === sel ? ' sel' : '') + (ctx.shared(n.id) ? ' shared' : ''), 'data-k': n.key }, gNodes);
        el('rect', { x: -n.w / 2, y: -NODE_H / 2, width: n.w, height: NODE_H, rx: n.top ? 8 : 17, filter: 'url(#gShadow)' }, g);
        const label = el('text', { x: n.count ? -8 : 0, y: 5, 'text-anchor': 'middle' }, g);
        const t = n.title.length > 30 ? n.title.slice(0, 29) + '…' : n.title;
        label.textContent = `${ctx.icon(n.id)} ${t}`;
        const tip = el('title', {}, g); tip.textContent = n.title + (ctx.shared(n.id) ? '\n⇄ also in another tree (where trees touch)' : '') + (n.count ? `\n${n.count} inside — ${n.open ? 'click ⊖ to fold' : 'click ⊕ to unfold'}` : '');
        if (n.count) {
          const b = el('g', { class: 'fold', 'data-fold': n.key, transform: `translate(${n.w / 2 - 14},0)` }, g);
          el('circle', { r: 10 }, b); const ft = el('text', { y: 4, 'text-anchor': 'middle' }, b); ft.textContent = n.open ? '−' : n.count > 99 ? '99+' : String(n.count);
        }
        n.g = g;
      }
      // where trees touch: the same note shown in two places
      const byNote = new Map(); for (const n of nodes) { if (!byNote.has(n.id)) byNote.set(n.id, []); byNote.get(n.id).push(n); }
      const touches = []; for (const list of byNote.values()) for (let i = 1; i < list.length; i++) touches.push([list[0], list[i]]);
      touches.forEach(([a, b]) => { const p = el('path', { class: 'touch' }, gTouch); p._ab = [a, b]; const t = el('title', {}, p); t.textContent = `“${a.title}” is in both places: where they touch`; });
      // shared roots under the ground
      const roots = [];
      for (const n of nodes) if (n.top) for (const to of ctx.rootsOf(n.id)) { const m = nodes.find((x) => x.top && x.id === to); if (m) { const p = el('path', { class: 'root' }, gRoots); p._ab = [n, m]; const t = el('title', {}, p); t.textContent = `${n.title} grows from ${m.title}’s roots`; roots.push(p); } }
      // connections made on purpose (one way → or both ways ↔): always shown
      for (const r of ctx.relLinks()) {
        const a = nodes.find((x) => x.id === r.from), b = nodes.find((x) => x.id === r.to); if (!a || !b || a === b) continue;
        const p = el('path', { class: 'rel' + (r.both ? ' both' : ''), 'marker-end': 'url(#gArrow)' }, gRel); if (r.both) p.setAttribute('marker-start', 'url(#gArrow)');
        p._ab = [a, b]; p._r = r; const t = el('title', {}, p); t.textContent = `${a.title} ${r.both ? '↔' : '→'} ${b.title}${r.label ? ' (' + r.label + ')' : ''} — click to change`;
      }
      // the tree buttons: fly to a tree
      treesBar.innerHTML = nodes.filter((n) => n.top).map((n) => `<button data-t="${n.key}" title="Fly to ${esc(n.title)} and show all of it">${esc(ctx.icon(n.id))} ${esc(n.title.length > 18 ? n.title.slice(0, 17) + '…' : n.title)}</button>`).join('');
      if (hits.length) for (const n of nodes) n.g.classList.toggle('hit', hits.includes(n.id));
      // animate from where things were to where they are now
      const from = new Map(); for (const n of nodes) { const o = old.get(n.key) || (n.parent && old.get(n.parent.key)) || null; from.set(n.key, o || { x: n.x, y: n.y }); }
      const frame = (t) => { for (const n of nodes) { const f = from.get(n.key); n.cx = f.x + (n.x - f.x) * t; n.cy = f.y + (n.y - f.y) * t; } place(); };
      if (animate && old.size) tween(260, frame); else frame(1);
      drawLinks();
    }
    function place() {
      for (const n of nodes) {
        n.g.setAttribute('transform', `translate(${n.cx},${n.cy}) scale(${n.s})`);
        if (n.edge) { const p = n.parent; const y0 = p.cy - (NODE_H / 2) * p.s, y1 = n.cy + (NODE_H / 2) * n.s; if (n.attach) { const ay = p.cy + n.attach * p.s; n.edge.setAttribute('d', `M${p.cx},${y0} L${p.cx},${ay} C${p.cx},${(ay + y1) / 2} ${n.cx},${(ay + y1) / 2 + 8} ${n.cx},${y1}`); } else n.edge.setAttribute('d', `M${p.cx},${y0} C${p.cx},${(y0 + y1) / 2} ${n.cx},${(y0 + y1) / 2 + 10} ${n.cx},${y1}`); }
        if (n.trunk) { n.trunk.setAttribute('d', `M${n.cx},${n.cy + (NODE_H / 2) * n.s} L${n.cx},${n.groundY ?? 0}`); n.trunk.setAttribute('stroke-width', 12 * n.s); }
      }
      for (const p of gTouch.children) { const [a, b] = p._ab; const top = Math.min(a.cy, b.cy) - 60 - Math.abs(a.cx - b.cx) * 0.08; p.setAttribute('d', `M${a.cx},${a.cy - (NODE_H / 2) * a.s} C${a.cx},${top} ${b.cx},${top} ${b.cx},${b.cy - (NODE_H / 2) * b.s}`); }
      for (const p of gRoots.children) { const [a, b] = p._ab; const ga = (a.groundY ?? 0) + 6, gb = (b.groundY ?? 0) + 6; const d = Math.max(ga, gb) + 26 + Math.abs(a.cx - b.cx) * 0.05; p.setAttribute('d', `M${a.cx},${ga} C${a.cx},${d} ${b.cx},${d} ${b.cx},${gb}`); }
      for (const p of gRel.children) { const [a, b] = p._ab; const e = edgePts(a, b); const mx = (e.x1 + e.x2) / 2, my = (e.y1 + e.y2) / 2 - Math.min(80, Math.abs(e.x2 - e.x1) * 0.15) - 20; p.setAttribute('d', `M${e.x1},${e.y1} Q${mx},${my} ${e.x2},${e.y2}`); }
      for (const p of gLinks.children) { const [a, b] = p._ab; p.setAttribute('d', `M${a.cx},${a.cy} Q${(a.cx + b.cx) / 2},${Math.min(a.cy, b.cy) - 50} ${b.cx},${b.cy}`); }
    }
    // where a line meets a note: on the edge of its box, not its middle
    function edgePts(a, b) {
      const clip = (n, ox, oy) => { const dx = ox - n.cx, dy = oy - n.cy; const sx = dx ? ((n.w / 2) * n.s + 3) / Math.abs(dx) : 1e9, sy = dy ? ((NODE_H / 2) * n.s + 3) / Math.abs(dy) : 1e9; const t = Math.min(sx, sy, 1); return { x: n.cx + dx * t, y: n.cy + dy * t }; };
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
    function applyCam() { cam.setAttribute('transform', `translate(${camera.x},${camera.y}) scale(${camera.k})`); svg.classList.toggle('far', camera.k < 0.5); svg.classList.toggle('very-far', camera.k < 0.28); moveCard(); }
    function flyTo(target, ms = 380) { const a = { ...camera }; tween(ms, (t) => { camera = { x: a.x + (target.x - a.x) * t, y: a.y + (target.y - a.y) * t, k: a.k + (target.k - a.k) * t }; applyCam(); }); }
    const view = () => ({ w: svg.clientWidth || 900, h: svg.clientHeight || 600 });
    function fit(ms, list) {
      list = list || nodes; if (!list.length) return; const { w, h } = view();
      const xs = list.map((n) => n.x), ys = list.map((n) => n.y);
      const x0 = Math.min(...xs) - 120, x1 = Math.max(...xs) + 120, y0 = Math.min(...ys) - 60, y1 = Math.max(...list.map((n) => n.root && n.root.groundY != null ? n.root.groundY + 30 : n.y + 50));
      // room for the toolbar above and the tree buttons below (measured: the buttons wrap on narrow screens)
      const wr = wrap.getBoundingClientRect();
      const TOP = Math.max(20, tools.getBoundingClientRect().bottom - wr.top + 8);
      const BOTTOM = Math.max(20, treesBar.offsetHeight ? wr.bottom - treesBar.getBoundingClientRect().top + 8 : 20);
      const k = Math.max(0.15, Math.min(1.3, Math.min(w / (x1 - x0), (h - TOP - BOTTOM) / (y1 - y0))));
      // the ground sits near the bottom edge when everything fits, so the trees get the room
      const t = { k, x: w / 2 - ((x0 + x1) / 2) * k, y: TOP + (h - TOP - BOTTOM) / 2 - ((y0 + y1) / 2) * k };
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
    treesBar.addEventListener('click', (e) => { const b = e.target.closest('button[data-t]'); if (!b) return; const top = byKey.get(b.dataset.t); const list = nodes.filter((n) => n.root === top); select(null); fit(450, list); });

    // ---------------------------------------------------------------- folding, selecting, the card
    function toggle(key, open) {
      const n = byKey.get(key); if (!n) return; const want = open ?? !n.open;
      if (want) { opened.add(key); shut.delete(key); } else { shut.add(key); opened.delete(key); }
      saveOpen(); render();
    }
    function select(key) {
      sel = key; for (const g of gNodes.querySelectorAll('.sel')) g.classList.remove('sel');
      const n = byKey.get(key); if (!n) { card.hidden = true; drawLinks(); return; }
      n.g.classList.add('sel'); drawLinks();
      const acts = ctx.actions(n.key, n.id).concat([['🔗 Connect to…', () => connectMode(n.key), 'Then click the note to connect it to (or Shift-drag from this note)'], ['◎ Center', () => flyToNode(n), 'Fly to this note']]);
      card.innerHTML = `<b>${esc(ctx.icon(n.id))} ${esc(n.title)}</b><p>${esc(ctx.snippet(n.id)) || '<i>Empty: open it to write.</i>'}</p><small>${esc(ctx.where(n.key))}</small><div class="acts">${acts.map((a, i) => `<button data-a="${i}" title="${esc(a[2] || '')}">${esc(a[0])}</button>`).join('')}</div>`;
      card.onclick = (e) => { const b = e.target.closest('button[data-a]'); if (b) { acts[+b.dataset.a][1](); } };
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
      if (e.key === 'Escape') { connectMode(null); chooser.hidden = true; select(null); }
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
      if (z === 'in') zoomAt(w / 2, h / 2, 1.3); if (z === 'out') zoomAt(w / 2, h / 2, 1 / 1.3); if (z === 'fit') fit();
      if (z === 'me') { const n = byKey.get(sel) || nodes.find((x) => x.id === ctx.current()); if (n) { select(n.key); flyToNode(n); } }
      if (z === 'more') { const deepest = Math.max(0, ...nodes.filter((n) => n.open || !n.count).map((n) => n.depth)); for (const n of nodes) if (n.count && !n.open && n.depth <= deepest) { opened.add(n.key); shut.delete(n.key); } saveOpen(); render(); setTimeout(() => fit(), 280); }
      if (z === 'less') { for (const n of nodes) if (n.depth >= 1) { shut.add(n.key); opened.delete(n.key); } saveOpen(); render(); setTimeout(() => fit(), 280); }
    });
    new ResizeObserver(() => moveCard()).observe(wrap);

    return {
      show(m, focus) {
        const again = m === mode && focus === focusId && fitted; mode = m; focusId = focus; render(again);
        if (!again) { fitted = true; fit(0); const cur = nodes.find((n) => n.id === ctx.current()); if (cur && m === 'tree' && cur.depth > 1) { select(cur.key); flyToNode(cur, Math.max(0.9, camera.k)); } }
      },
      refresh() { render(); if (sel && !byKey.get(sel)) select(null); else if (sel) select(sel); },
      fit, select,
    };
  }
  window.MCGrove = { mount: (wrap, ctx) => Grove(wrap, ctx) };
})();
