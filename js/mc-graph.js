/* MCGraph: the knowledge graph (2D) and the living forest (3D), one engine on a plain canvas (no library: works as file://).
     2D Graph   every note a dot, every connection a line; a force layout pulls what is linked together
     3D Trees   each tree grown in 3D (golden-angle branching, the way plants spread leaves), roots in the ground, roots of trees
                that share notes meet underground, links glow and pulse between trees; it sways a little: alive
     3D Web     the same notes as a 3D cloud, roots low and leaves high
   Size by weight (links, notes inside, length) so the major notes stand out; the Hubs list names them.
     drag = turn (3D) / move (2D)   Shift or right drag = slide   wheel = zoom   click a note = its card   double-click = fly to it
     F = fit   Esc = back from Near   arrows = turn */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  const P = JSON.parse(localStorage.getItem('mindcraft-graph') || '{}');
  const opt = Object.assign({ layout3: 'trees', sizeBy: 'weight', tree: true, links: true, roots: true, labels: true, spin: true, near: 2, drag3: 'turn' }, P);
  const saveOpt = () => localStorage.setItem('mindcraft-graph', JSON.stringify(opt));
  let host, cv, ctx, W = 0, H = 0, dpr = 1, mode = '2d', paused = true, raf = 0, tmo = 0, t0 = performance.now();
  let nodes = new Map(), list = [], edges = [], tops = [], rootLinks = [], hubs = [], sig = '';
  let cam = { yaw: 0.6, pitch: 0.32, dist: 900, tx: 0, ty: 120, tz: 0 }, flat = { x: 0, y: 0, z: 1 }, fly = null;
  let hover = null, picked = null, nearSet = null, find = '', matches = null, alpha = 1, lastUse = 0, drag = null, proj = [];

  // ---------------------------------------------------------------- data
  function build() {
    const old = nodes; nodes = new Map(); edges = []; tops = M().tops(); const keys = new Set();
    const edge = (a, b, kind) => { const k = kind + a + '|' + b; if (a === b || keys.has(k) || keys.has(kind + b + '|' + a)) return; keys.add(k); edges.push({ a, b, kind, ph: Math.random() }); };
    tops.forEach((top, ti) => {
      const hue = (ti * 137.5 + 95) % 360, bush = M().isBush(top);
      const queue = [[top, null, 0]];
      while (queue.length && nodes.size < 6000) {
        const [id, par, d] = queue.shift(); const n = S().notes.get(id); if (!n || n.trashed) continue;
        if (nodes.has(id)) { if (par) edge(par, id, 'clone'); continue; }
        const o = old.get(id);
        nodes.set(id, { id, title: n.title || 'Untitled', top, ti, bush, hue, depth: d, parent: par, kids: [], len: (n.html || '').length, sub: 1, deg: 0, phase: Math.random() * 6.3,
          x: o ? o.x : NaN, y: o ? o.y : 0, z: o ? o.z : 0, vx: 0, vy: 0, vz: 0, fx: null, _lay: o ? o._lay : '' });
        if (par) { nodes.get(par).kids.push(id); edge(par, id, 'tree'); }
        for (const b of S().kidsOf(id)) queue.push([b.note, id, d + 1]);
      }
    });
    for (const r of M().relLinks()) if (nodes.has(r.from) && nodes.has(r.to)) edge(r.from, r.to, 'rel');
    for (const id of nodes.keys()) for (const to of M().linksOf(id)) if (nodes.has(to)) edge(id, to, 'text');
    list = [...nodes.values()];
    for (const n of [...list].sort((a, b) => b.depth - a.depth)) if (n.parent) nodes.get(n.parent).sub += n.sub;
    for (const e of edges) if (e.kind !== 'tree') { nodes.get(e.a).deg++; nodes.get(e.b).deg++; }
    for (const n of list) { n.weight = 1 + n.deg * 2 + Math.log2(1 + n.sub) + Math.min(4, n.len / 2500); }
    hubs = [...list].filter((n) => n.depth > 0).sort((a, b) => b.weight - a.weight).slice(0, 12);
    rootLinks = (M().treeLinks() || []).filter((p) => nodes.has(p.a) && nodes.has(p.b));
    const st = MCStyleOwn(); for (const n of list) { const o = st(n.id); n.fill = o.fill || o.branch || ''; n.icon = o.icon || ''; }
    sig = S().notes.size + '/' + S().branches.size + '/' + edges.length;
  }
  const MCStyleOwn = () => (window.MCStyle ? MCStyle.own : () => ({}));
  const radius = (n) => { const v = opt.sizeBy === 'content' ? 1 + Math.min(8, n.len / 800) : opt.sizeBy === 'inside' ? 1 + Math.log2(n.sub) : n.weight; return (n.depth === 0 ? 6 : 2.5) + Math.sqrt(v) * 2.2; };
  const colour = (n, a = 1) => n.fill ? n.fill : n.depth === 0 ? `hsla(${n.bush ? 35 : 45},85%,55%,${a})` : n.kids.length ? `hsla(${n.hue},${n.bush ? 30 : 45}%,${mode === '2d' ? 40 : 52}%,${a})` : `hsla(${n.bush ? 70 : n.hue},${n.bush ? 35 : 60}%,${mode === '2d' ? 50 : 60}%,${a})`;

  // ---------------------------------------------------------------- layouts
  function growTrees() {
    const sizes = tops.map((id) => nodes.get(id)).filter(Boolean);
    const cols = Math.max(1, Math.ceil(Math.sqrt(sizes.length * 1.6)));
    let maxR = 0; const rOf = (t) => 70 * (1 + Math.log10(t.sub + 1)) * (t.bush ? 0.6 : 1);
    for (const t of sizes) maxR = Math.max(maxR, rOf(t));
    const gap = maxR * 2.4 + 60;
    sizes.forEach((t, i) => {
      const col = i % cols, row = Math.floor(i / cols); const bx = (col - (cols - 1) / 2) * gap + (row % 2) * gap * 0.35, bz = (row - (Math.ceil(sizes.length / cols) - 1) / 2) * gap * 0.9;
      const len = rOf(t) * 0.75, trunk = t.bush ? len * 0.5 : len * 1.7;
      t.base = [bx, 0, bz]; t.x = bx; t.y = trunk; t.z = bz;
      const grow = (n, dir, l, d) => {
        const ks = n.kids.map((k) => nodes.get(k)).filter((k) => k && k.parent === n.id); const many = ks.length;
        const tilt = Math.min(1.25, 0.42 + d * 0.14 + Math.min(0.5, many * 0.02));
        const u = norm(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(dir, u);
        ks.forEach((k, j) => {
          const a = j * GOLD + d * 1.3 + t.ti, s = Math.sin(tilt), c = Math.cos(tilt);
          let nd = [dir[0] * c + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * s, dir[1] * c + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * s + 0.28, dir[2] * c + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * s];
          nd = norm(nd); const kl = l * (0.72 + 0.25 * Math.min(1, Math.log10(k.sub + 1)));
          k.x = n.x + nd[0] * kl; k.y = n.y + nd[1] * kl; k.z = n.z + nd[2] * kl; grow(k, nd, l * 0.74, d + 1);
        });
      };
      grow(t, [0, 1, 0], len, 0);
    });
  }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function seed(d3) {
    const tn = tops.length || 1;
    for (const n of list) if (!Number.isFinite(n.x) || (d3 && !n.z) || n._lay !== mode) {
      n._lay = mode; const p = n.parent && nodes.get(n.parent);
      if (!p || !Number.isFinite(p.x)) { const a = n.ti / tn * Math.PI * 2, R = 60 + 40 * Math.sqrt(tn); n.x = Math.cos(a) * R; n.y = d3 ? 0 : Math.sin(a) * R; n.z = d3 ? Math.sin(a) * R : 0; }
      else { n.x = p.x + (Math.random() - 0.5) * 40; n.y = p.y + (d3 ? 25 : (Math.random() - 0.5) * 40); n.z = d3 ? p.z + (Math.random() - 0.5) * 40 : 0; }
    }
  }
  function tick() {   // force layout, 2 or 3 dimensions; neighbours found through a grid so it stays fast
    const d3 = mode === '3d', C = 70, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
    for (const n of list) { const k = key(Math.floor(n.x / C), Math.floor(n.y / C), d3 ? Math.floor(n.z / C) : 0); (grid.get(k) || grid.set(k, []).get(k)).push(n); }
    const rep = 900 * alpha;
    for (const n of list) {
      const gx = Math.floor(n.x / C), gy = Math.floor(n.y / C), gz = d3 ? Math.floor(n.z / C) : 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = d3 ? -1 : 0; k <= (d3 ? 1 : 0); k++) {
        const cell = grid.get(key(gx + i, gy + j, gz + k)); if (!cell) continue;
        for (const m of cell) { if (m === n) continue; const dx = n.x - m.x, dy = n.y - m.y, dz = n.z - m.z; const d2 = dx * dx + dy * dy + dz * dz + 0.01; if (d2 > C * C) continue; const f = rep / d2; n.vx += dx * f; n.vy += dy * f; n.vz += dz * f; }
      }
      n.vx -= n.x * 0.0009 * alpha; n.vz -= n.z * 0.0009 * alpha; if (!d3) n.vy -= n.y * 0.0009 * alpha;
      if (d3) n.vy += ((n.depth * 55) - n.y) * 0.02 * alpha;   // roots low, leaves high
    }
    for (const e of edges) {
      const a = nodes.get(e.a), b = nodes.get(e.b); const L = e.kind === 'tree' ? 38 : e.kind === 'clone' ? 60 : 90, k = (e.kind === 'tree' ? 0.06 : 0.025) * alpha;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1, f = (d - L) / d * k;
      a.vx += dx * f; a.vy += dy * f; a.vz += dz * f; b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
    }
    for (const n of list) {
      if (n.fx) { n.x = n.fx[0]; n.y = n.fx[1]; n.vx = n.vy = n.vz = 0; continue; }
      n.vx *= 0.82; n.vy *= 0.82; n.vz *= 0.82; const cap = 30;
      n.x += Math.max(-cap, Math.min(cap, n.vx)); n.y += Math.max(-cap, Math.min(cap, n.vy)); if (d3) n.z += Math.max(-cap, Math.min(cap, n.vz)); else n.z = 0;
    }
    alpha = Math.max(0, alpha * 0.985 - 0.0005);
  }
  const trees3 = () => mode === '3d' && opt.layout3 === 'trees';

  // ---------------------------------------------------------------- camera
  function project(x, y, z) {
    if (mode === '2d') return { sx: W / 2 + (x - flat.x) * flat.z, sy: H / 2 + (y - flat.y) * flat.z, s: flat.z, d: 0 };
    const rx = x - cam.tx, ry = y - cam.ty, rz = z - cam.tz, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = rx * cy - rz * sy, z1 = rx * sy + rz * cy, y2 = ry * cp + z1 * sp, z2 = -ry * sp + z1 * cp, d = z2 + cam.dist;
    if (d < 20) return null; const F = Math.min(W, H) * 1.1, s = F / d;
    return { sx: W / 2 + x1 * s, sy: H / 2 - y2 * s, s, d };
  }
  function fit() {
    const show = list.filter(vis); if (!show.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const n of show) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); z0 = Math.min(z0, n.z); z1 = Math.max(z1, n.z); }
    if (mode === '2d') { flat.x = (x0 + x1) / 2; flat.y = (y0 + y1) / 2; flat.z = Math.max(0.05, Math.min(3, Math.min((W - 80) / (x1 - x0 + 40), (H - 80) / (y1 - y0 + 40)))); }
    else { const r = Math.max(80, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2); fly = { tx: (x0 + x1) / 2, ty: (y0 + y1) / 2, tz: (z0 + z1) / 2, dist: r * 1.7 }; }
  }
  const vis = (n) => !nearSet || nearSet.has(n.id);

  // ---------------------------------------------------------------- drawing
  function frame() {
    cancelAnimationFrame(raf); clearTimeout(tmo); if (paused || !host || host.hidden) return;
    const t = (performance.now() - t0) / 1000;
    if (!trees3() && alpha > 0.01) for (let i = 0; i < 2; i++) tick();
    if (fly) { const k = 0.12; let done = true; for (const p of ['tx', 'ty', 'tz', 'dist']) { cam[p] += (fly[p] - cam[p]) * k; if (Math.abs(fly[p] - cam[p]) > 0.5) done = false; } if (done) fly = null; }
    if (mode === '3d' && opt.spin && !drag && performance.now() - lastUse > 3500) cam.yaw += 0.0016;
    draw(t);
    raf = requestAnimationFrame(frame); tmo = setTimeout(frame, 120);   // keeps going when the page is in the background too
  }
  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const d3 = mode === '3d', sway = trees3();
    if (d3) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1628'); g.addColorStop(0.62, '#1c2c47'); g.addColorStop(1, '#2a2a24'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); drawGround(); }
    // where every note is on screen this frame (leaves sway in the 3D trees)
    proj = [];
    const pos = new Map();
    for (const n of list) {
      if (!vis(n)) continue;
      let x = n.x, y = n.y, z = n.z;
      if (sway && n.depth > 0) { const w = Math.min(10, n.depth * 1.6); x += Math.sin(t * 0.7 + n.phase) * w; z += Math.cos(t * 0.55 + n.phase) * w * 0.7; }
      const p = project(x, y, z); if (!p) continue; p.n = n; p.r = radius(n) * (d3 ? p.s * 1.1 : Math.max(0.55, Math.min(1.6, flat.z))); pos.set(n.id, p); proj.push(p);
    }
    const lit = new Set(); const focusN = hover || picked; if (focusN) { lit.add(focusN.id); for (const e of edges) { if (e.a === focusN.id) lit.add(e.b); if (e.b === focusN.id) lit.add(e.a); } }
    const dim = (id) => (matches && !matches.has(id)) || (focusN && lit.size > 1 && !lit.has(id) && hover);
    // roots in the ground, and where trees share notes their roots meet
    if (sway && opt.roots) for (const tid of tops) { const tn = nodes.get(tid); if (!tn || !tn.base || !vis(tn)) continue;
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + tn.ti, L = 30 + (i % 3) * 14; const p0 = project(tn.base[0], 0, tn.base[2]), p1 = project(tn.base[0] + Math.cos(a) * L, -18 - (i % 2) * 10, tn.base[2] + Math.sin(a) * L); if (!p0 || !p1) continue;
        ctx.strokeStyle = 'rgba(150,110,70,.55)'; ctx.lineWidth = Math.max(1, 3 * p0.s); ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.quadraticCurveTo((p0.sx + p1.sx) / 2, p1.sy, p1.sx, p1.sy); ctx.stroke(); } }
    if (sway && opt.roots) for (const rl of rootLinks) { const A = nodes.get(rl.a), B = nodes.get(rl.b); if (!A || !B || !A.base || !B.base || !vis(A) || !vis(B)) continue;
      const p0 = project(A.base[0], 0, A.base[2]), p1 = project(B.base[0], 0, B.base[2]), pm = project((A.base[0] + B.base[0]) / 2, -60, (A.base[2] + B.base[2]) / 2); if (!p0 || !p1 || !pm) continue;
      const w = 1 + Math.min(5, rl.shared.length + rl.links.length * 0.5); ctx.strokeStyle = `rgba(240,190,90,${0.35 + 0.2 * Math.sin(t * 1.4 + A.ti)})`; ctx.lineWidth = w * pm.s * 1.2;
      ctx.beginPath(); ctx.moveTo(p0.sx, p0.sy); ctx.quadraticCurveTo(2 * pm.sx - (p0.sx + p1.sx) / 2, 2 * pm.sy - (p0.sy + p1.sy) / 2, p1.sx, p1.sy); ctx.stroke(); }
    // trunks
    if (sway) for (const tid of tops) { const tn = nodes.get(tid), p = pos.get(tid); if (!tn || !p || !tn.base) continue; const b = project(tn.base[0], 0, tn.base[2]); if (!b) continue;
      ctx.strokeStyle = tn.bush ? '#6f6a3a' : '#7a5530'; ctx.lineWidth = Math.max(2, (4 + Math.log2(tn.sub + 1) * 1.6) * p.s); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(b.sx, b.sy); ctx.lineTo(p.sx, p.sy); ctx.stroke(); }
    // lines: branches (wood in 3D), clones (gold dashes), links (blue / violet arcs that pulse)
    ctx.lineCap = 'round';
    for (const e of edges) {
      const a = pos.get(e.a), b = pos.get(e.b); if (!a || !b) continue;
      if (e.kind === 'tree' && !opt.tree) continue; if ((e.kind === 'rel' || e.kind === 'text') && !opt.links) continue;
      const hot = focusN && (e.a === focusN.id || e.b === focusN.id), faded = dim(e.a) && dim(e.b);
      ctx.globalAlpha = faded ? 0.08 : 1; ctx.setLineDash(e.kind === 'clone' ? [5, 4] : []);
      if (e.kind === 'tree') { const nb = nodes.get(e.b); ctx.strokeStyle = d3 ? (sway ? `rgba(${120 - nb.depth * 6},${86 + nb.depth * 8},${50},.95)` : 'rgba(170,190,220,.35)') : 'rgba(120,135,160,.45)'; ctx.lineWidth = d3 ? Math.max(0.7, (sway ? 1 + Math.log2(nb.sub + 1) : 0.8) * b.s * 1.3) : 1; ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke(); }
      else {
        const col = e.kind === 'clone' ? '230,180,60' : e.kind === 'rel' ? '80,150,255' : '180,110,255';
        ctx.strokeStyle = `rgba(${col},${hot ? 0.95 : d3 ? 0.55 : 0.6})`; ctx.lineWidth = hot ? 2.4 : 1.4;
        const mx = (a.sx + b.sx) / 2, my = (a.sy + b.sy) / 2 - Math.hypot(b.sx - a.sx, b.sy - a.sy) * 0.18;
        ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.quadraticCurveTo(mx, my, b.sx, b.sy); ctx.stroke();
        if (e.kind !== 'clone' && !faded) { const f = (t * 0.35 + e.ph) % 1, q = 1 - f; const px = q * q * a.sx + 2 * q * f * mx + f * f * b.sx, py = q * q * a.sy + 2 * q * f * my + f * f * b.sy; ctx.fillStyle = `rgba(${col},.95)`; ctx.beginPath(); ctx.arc(px, py, hot ? 3.2 : 2.2, 0, 6.3); ctx.fill(); }
      }
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    // the notes, far ones first
    if (d3) proj.sort((a, b) => b.d - a.d);
    const hubSet = new Set(hubs.slice(0, 8).map((n) => n.id));
    for (const p of proj) {
      const n = p.n, r = p.r * (sway && !n.kids.length ? 1 + 0.07 * Math.sin(t * 1.3 + n.phase) : 1), faded = dim(n.id);
      ctx.globalAlpha = faded ? 0.15 : 1;
      if (d3) { const g = ctx.createRadialGradient(p.sx - r * 0.35, p.sy - r * 0.35, r * 0.1, p.sx, p.sy, r); g.addColorStop(0, '#fff'); g.addColorStop(0.25, colour(n)); g.addColorStop(1, shade(n)); ctx.fillStyle = g; }
      else ctx.fillStyle = colour(n);
      ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(1.2, r), 0, 6.3); ctx.fill();
      if (n === picked || n === hover || (matches && matches.has(n.id))) { ctx.strokeStyle = n === picked ? '#ffb000' : d3 ? '#fff' : '#1f6feb'; ctx.lineWidth = 2.2; ctx.stroke(); }
      if (d3 && (hubSet.has(n.id) || n === hover || n === picked)) { ctx.fillStyle = `rgba(255,230,150,${0.12 + 0.06 * Math.sin(t * 2 + n.phase)})`; ctx.beginPath(); ctx.arc(p.sx, p.sy, r * 2.2, 0, 6.3); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    // labels: the tree tops, the hubs, what you point at or find, and all of them when you come close
    if (opt.labels) {
      ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const placed = [];
      const want = proj.filter((p) => p.n.depth === 0 || hubSet.has(p.n.id) || p.n === hover || p.n === picked || (matches && matches.has(p.n.id)) || p.r > (d3 ? 9 : 7) || (lit.has(p.n.id) && hover)).sort((a, b) => (b.n === hover) - (a.n === hover) || (b.n.depth === 0) - (a.n.depth === 0) || b.r - a.r);
      for (const p of want.slice(0, 160)) {
        if (dim(p.n.id) && p.n !== hover) continue;
        const txt = (p.n.depth === 0 ? (M().iconOf(p.n.id) + ' ') : '') + (p.n.title.length > 34 ? p.n.title.slice(0, 32) + '…' : p.n.title); const w = ctx.measureText(txt).width + 8, x = p.sx - w / 2, y = p.sy + p.r + 3;
        if (p.n !== hover && placed.some((q) => x < q[0] + q[2] && x + w > q[0] && y < q[1] + 16 && y + 16 > q[1])) continue; placed.push([x, y, w]);
        ctx.fillStyle = d3 ? 'rgba(10,16,30,.72)' : 'rgba(255,255,255,.85)'; roundRect(x, y, w, 16, 4); ctx.fill();
        ctx.fillStyle = d3 ? (p.n.depth === 0 ? '#ffe08a' : '#e8eefc') : '#1d2433'; ctx.fillText(txt, p.sx, y + 2);
      }
    }
  }
  const shade = (n) => n.depth === 0 ? '#7a5a10' : `hsl(${n.bush ? 70 : n.hue},45%,24%)`;
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawGround() {
    ctx.strokeStyle = 'rgba(120,160,110,.16)'; ctx.lineWidth = 1; const R = 1400, st = 100;
    for (let i = -R; i <= R; i += st) for (const [a, b] of [[[i, 0, -R], [i, 0, R]], [[-R, 0, i], [R, 0, i]]]) {
      const p = project(a[0] + cam.tx - (cam.tx % st), 0, a[2] + cam.tz - (cam.tz % st)), q = project(b[0] + cam.tx - (cam.tx % st), 0, b[2] + cam.tz - (cam.tz % st)); if (!p || !q) continue; ctx.beginPath(); ctx.moveTo(p.sx, p.sy); ctx.lineTo(q.sx, q.sy); ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- the frame around it
  function mount(el) {
    host = el;
    el.innerHTML = `<div class="mcg-bar">
      <span class="mcg-modes" role="group" aria-label="Kind"><button data-g="2d" title="Knowledge graph, flat">🕸 Graph</button><button data-g="3d" title="3D: living trees and their links">🌳 3D</button></span>
      <span class="mcg-l3" role="group" aria-label="3D layout"><button data-l="trees" title="Grown as trees: trunk, branches, leaves, roots">Trees</button><button data-l="web" title="A 3D web: roots low, leaves high, linked notes pulled together">Web</button></span>
      <label title="What makes a note bigger">Size <select data-o="sizeBy"><option value="weight">by weight (links + inside + length)</option><option value="content">by length</option><option value="inside">by notes inside</option></select></label>
      <label title="Branch lines (the tree)"><input type="checkbox" data-c="tree"> Branches</label><label title="Connections and links in the text"><input type="checkbox" data-c="links"> Links</label>
      <label class="o3" title="Roots in the ground; where trees share notes their roots meet"><input type="checkbox" data-c="roots"> Roots</label><label title="Names"><input type="checkbox" data-c="labels"> Names</label>
      <label class="o3" title="Turn slowly when you leave it alone"><input type="checkbox" data-c="spin"> Spin</label>
      <input type="search" class="mcg-find" placeholder="Find…" title="Light up the notes that match">
      <button data-a="near" title="Only the picked note and what is near it (2 steps); Esc for all">◎ Near</button><button data-a="fit" title="Fit it all in (F)">⤢ Fit</button><button data-a="hubs" title="The most connected notes: the major ones">★ Hubs</button>
      <span class="mcg-drag o3" role="group" aria-label="What a drag does"><button data-d="turn" title="Dragging turns the forest around (Shift, right or middle button drag: move it)">⟳ Turn</button><button data-d="move" title="Dragging moves the forest on the screen: up, down, sideways">✋ Move</button></span></div>
      <div class="mcg-stage"><canvas></canvas><div class="mcg-card" hidden></div><div class="mcg-hubs" hidden></div><div class="mcg-tip" hidden></div><div class="mc-legend-panel mcg-lp${localStorage.getItem('mindcraft-legend-graph') === 'open' ? '' : ' shut'}"><button class="lp-head" title="What is shown (sizes, branches, links, names) and what the lines and colours mean. Click to show or hide">ⓘ Show and legend <b class="lp-arrow">▾</b></button><div class="mcg-legend"></div></div>
      <div class="mcg-nav o3" aria-label="Move around"><button data-nav="up" title="Move the forest up (Page Up)">▲</button><button data-nav="left" title="Move it left (Shift+←)">◀</button><button data-nav="fit" title="Fit it all in (F)">⌂</button><button data-nav="right" title="Move it right (Shift+→)">▶</button><button data-nav="down" title="Move the forest down, the ground lower (Page Down)">▼</button>
      <button data-nav="tl" title="Turn left (←)">⟲</button><button data-nav="tiltU" title="Look from higher up (↑)">⤒</button><button data-nav="tr" title="Turn right (→)">⟳</button><button data-nav="in" title="Closer (+ or wheel)">＋</button><button data-nav="tiltD" title="Look from lower down (↓)">⤓</button><button data-nav="out" title="Further (− or wheel)">－</button></div></div>`;
    cv = el.querySelector('canvas'); ctx = cv.getContext('2d');
    { const lp = el.querySelector('.mcg-lp'); const box = document.createElement('div'); box.className = 'mcg-show'; box.innerHTML = '<div class="lp-sub">Show</div>'; for (const x of el.querySelectorAll('.mcg-bar > label')) box.append(x); lp.insertBefore(box, lp.querySelector('.mcg-legend')); lp.querySelector('.lp-head').addEventListener('click', () => { lp.classList.toggle('shut'); localStorage.setItem('mindcraft-legend-graph', lp.classList.contains('shut') ? 'shut' : 'open'); }); }
    new ResizeObserver(size).observe(el.querySelector('.mcg-stage'));
    for (const c of el.querySelectorAll('[data-c]')) { c.checked = !!opt[c.dataset.c]; c.addEventListener('change', () => { opt[c.dataset.c] = c.checked; saveOpt(); }); }
    const so = el.querySelector('[data-o=sizeBy]'); so.value = opt.sizeBy; so.addEventListener('change', () => { opt.sizeBy = so.value; saveOpt(); });
    el.querySelector('.mcg-find').addEventListener('input', (e) => { find = e.target.value.trim().toLowerCase(); matches = find ? new Set(list.filter((n) => n.title.toLowerCase().includes(find)).map((n) => n.id)) : null; status(); });
    el.querySelector('.mcg-find').addEventListener('keydown', (e) => { if (e.key === 'Enter' && matches && matches.size) { const n = nodes.get([...matches][0]); pick(n); flyTo(n); } });
    el.querySelector('.mcg-bar').addEventListener('click', (e) => {
      const g = e.target.closest('[data-g]'); if (g) return M().view(g.dataset.g === '3d' ? 'g3d' : 'graph');
      const l = e.target.closest('[data-l]'); if (l) { opt.layout3 = l.dataset.l; saveOpt(); relayout(true); return; }
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'fit') fit();
      if (a.dataset.a === 'near') { if (nearSet) { nearSet = null; } else { const n = picked || nodes.get(M().cur().note); if (n) nearOf(n); } bar(); fit(); }
      if (a.dataset.a === 'hubs') { const h = host.querySelector('.mcg-hubs'); h.hidden = !h.hidden; drawHubs(); }
    });
    const stage = el.querySelector('.mcg-stage');
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { hover = null; tip(); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => { e.preventDefault(); lastUse = performance.now(); const k = Math.exp(-e.deltaY * 0.0012); if (mode === '2d') { const r = cv.getBoundingClientRect(), mx = e.clientX - r.left - W / 2, my = e.clientY - r.top - H / 2; const wx = flat.x + mx / flat.z, wy = flat.y + my / flat.z; flat.z = Math.max(0.03, Math.min(6, flat.z * k)); flat.x = wx - mx / flat.z; flat.y = wy - my / flat.z; } else { fly = null; cam.dist = Math.max(60, Math.min(20000, cam.dist / k)); saveCam(); } }, { passive: false });
    cv.addEventListener('dblclick', (e) => { const p = hit(e); if (p) flyTo(p.n); });
    el.addEventListener('keydown', (e) => { if (e.target.closest('input,select')) return; lastUse = performance.now();
      if (e.key === 'f' || e.key === 'F') fit(); else if (e.key === 'Escape') { if (nearSet) { nearSet = null; bar(); fit(); } else card(null); }
      else if (e.shiftKey && e.key.startsWith('Arrow')) { fly = null; slide(e.key === 'ArrowLeft' ? 30 : e.key === 'ArrowRight' ? -30 : 0, e.key === 'ArrowUp' ? 30 : e.key === 'ArrowDown' ? -30 : 0); }
      else if (e.key === 'PageUp' || e.key === 'PageDown') { fly = null; slide(0, e.key === 'PageUp' ? 40 : -40); }
      else if (e.key === '+' || e.key === '=') cam.dist = Math.max(60, cam.dist * 0.9); else if (e.key === '-') cam.dist = Math.min(20000, cam.dist / 0.9);
      else if (e.key === 'ArrowLeft') cam.yaw -= 0.08; else if (e.key === 'ArrowRight') cam.yaw += 0.08; else if (e.key === 'ArrowUp') cam.pitch = Math.min(1.45, cam.pitch + 0.06); else if (e.key === 'ArrowDown') cam.pitch = Math.max(-0.2, cam.pitch - 0.06); else return; e.preventDefault(); saveCam(); });
    stage.tabIndex = 0;
    el.querySelector('.mcg-card').addEventListener('click', onCard);
    el.querySelector('.mcg-drag').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; opt.drag3 = b.dataset.d; saveOpt(); bar(); });
    // the navigator: hold a button and it keeps going
    let rep = 0; const nav = el.querySelector('.mcg-nav');
    const act = (k) => { lastUse = performance.now(); fly = null; const st = 14;
      if (k === 'up') slide(0, st); else if (k === 'down') slide(0, -st); else if (k === 'left') slide(st, 0); else if (k === 'right') slide(-st, 0);   // the forest goes the way the arrow points
      else if (k === 'tl') cam.yaw -= 0.03; else if (k === 'tr') cam.yaw += 0.03; else if (k === 'tiltU') cam.pitch = Math.min(1.45, cam.pitch + 0.025); else if (k === 'tiltD') cam.pitch = Math.max(-0.2, cam.pitch - 0.025);
      else if (k === 'in') cam.dist = Math.max(60, cam.dist * 0.96); else if (k === 'out') cam.dist = Math.min(20000, cam.dist / 0.96); };
    nav.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-nav]'); if (!b) return; e.preventDefault(); const k = b.dataset.nav; if (k === 'fit') { fit(); return; } act(k); clearInterval(rep); rep = setInterval(() => act(k), 40); });
    const stop = () => { if (rep) { clearInterval(rep); rep = 0; saveCam(); } };
    addEventListener('pointerup', stop); nav.addEventListener('pointerleave', stop);
    el.querySelector('.mcg-hubs').addEventListener('click', (e) => { const h = e.target.closest('[data-id]'); if (h) { const n = nodes.get(h.dataset.id); pick(n); flyTo(n); card(n); } });
  }
  function size() { const st = host.querySelector('.mcg-stage'); const r = st.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; W = Math.max(50, r.width); H = Math.max(50, r.height); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  function hit(e) { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 1e9; for (const p of proj) { const d = Math.hypot(p.sx - x, p.sy - y); if (d <= Math.max(6, p.r + 3) && (!best || (mode === '3d' ? p.d < best.d : d < bd))) { best = p; bd = d; } } return best; }
  function down(e) { if (e.button === 1) e.preventDefault(); cv.setPointerCapture(e.pointerId); lastUse = performance.now(); const p = hit(e); drag = { x: e.clientX, y: e.clientY, p, moved: false, pan: e.shiftKey || e.button === 2 || e.button === 1 || (mode === '3d' && opt.drag3 === 'move') }; if (p && mode === '2d') { p.n.fx = [p.n.x, p.n.y]; alpha = Math.max(alpha, 0.3); } }
  function move(e) {
    if (!drag) { const p = hit(e); hover = p ? p.n : null; cv.style.cursor = p ? 'pointer' : mode === '3d' ? (opt.drag3 === 'move' ? 'move' : 'grab') : 'default'; tip(e, p); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true; drag.x = e.clientX; drag.y = e.clientY; lastUse = performance.now();
    if (mode === '2d') { if (drag.p && !drag.pan) { drag.p.n.fx[0] += dx / flat.z; drag.p.n.fx[1] += dy / flat.z; alpha = Math.max(alpha, 0.25); } else { flat.x -= dx / flat.z; flat.y -= dy / flat.z; } }
    else if (drag.pan) { fly = null; slide(-dx, -dy); }
    else { cam.yaw += dx * 0.006; cam.pitch = Math.max(-0.2, Math.min(1.45, cam.pitch + dy * 0.005)); }
  }
  // slide the forest on the screen by (dx, dy) pixels: sideways along the ground, up and down in height
  function slide(dx, dy) { const k = cam.dist / (Math.min(W, H) * 1.1); cam.tx += dx * Math.cos(cam.yaw) * k; cam.tz -= dx * Math.sin(cam.yaw) * k; cam.ty -= dy * k; }
  let camT = 0; function saveCam() { clearTimeout(camT); camT = setTimeout(() => localStorage.setItem('mindcraft-graph-cam', JSON.stringify({ yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, tx: cam.tx, ty: cam.ty, tz: cam.tz, layout: opt.layout3 })), 300); }
  function up(e) { if (!drag) return; const d = drag; drag = null; if (mode === '3d' && d.moved) saveCam(); if (d.p && mode === '2d') d.p.n.fx = null; if (!d.moved) { const p = hit(e); if (p) { pick(p.n); card(p.n, e); } else { card(null); } } }
  function tip(e, p) { const t = host.querySelector('.mcg-tip'); if (!p) { t.hidden = true; return; } const n = p.n, r = host.querySelector('.mcg-stage').getBoundingClientRect();
    t.innerHTML = `<b>${esc(n.title)}</b><br><span>${n.kids.length ? n.kids.length + ' inside · ' : ''}${n.deg ? n.deg + ' link' + (n.deg > 1 ? 's' : '') + ' · ' : ''}in ${esc(M().titleOf(n.top))}</span>`; t.hidden = false; t.style.left = Math.min(r.width - 220, e.clientX - r.left + 14) + 'px'; t.style.top = (e.clientY - r.top + 14) + 'px'; }
  function pick(n) { picked = n; if (!n) return; const b = S().placesOf(n.id)[0]; M()._pick = b ? { id: n.id, bid: b.id } : null; dispatchEvent(new CustomEvent('mindcraft-pick')); }
  function flyTo(n) { if (!n) return; if (mode === '2d') { flat.x = n.x; flat.y = n.y; flat.z = Math.max(flat.z, 1.2); } else fly = { tx: n.x, ty: n.y, tz: n.z, dist: Math.min(cam.dist, 420) }; }
  function nearOf(n) { const steps = opt.near; nearSet = new Set([n.id]); let front = [n.id]; for (let s = 0; s < steps; s++) { const nx = []; for (const e of edges) { if (front.includes(e.a) && !nearSet.has(e.b)) { nearSet.add(e.b); nx.push(e.b); } if (front.includes(e.b) && !nearSet.has(e.a)) { nearSet.add(e.a); nx.push(e.a); } } front = nx; } }
  function card(n, e) {
    const c = host.querySelector('.mcg-card'); if (!n) { c.hidden = true; return; }
    const links = edges.filter((x) => x.kind !== 'tree' && (x.a === n.id || x.b === n.id)).slice(0, 12);
    const path = (() => { const b = S().placesOf(n.id)[0]; return b ? S().pathOf(b).map((p) => p.title).join(' › ') : ''; })();
    c.innerHTML = `<button class="x" data-k="close" title="Close (Esc)">×</button><h4>${esc(M().iconOf(n.id))} ${esc(n.title)}</h4><p class="path">${esc(path)}</p>
      <p class="nums">${n.kids.length} inside · ${n.sub - 1} below · ${n.deg} link${n.deg === 1 ? '' : 's'} · weight ${n.weight.toFixed(1)}</p>
      ${links.length ? `<ul>${links.map((x) => { const o = nodes.get(x.a === n.id ? x.b : x.a); return `<li><a data-go="${o.id}" title="${x.kind === 'rel' ? 'A connection' : x.kind === 'text' ? 'A link in the text' : 'The same note in another place'}">${x.kind === 'rel' ? '↔' : x.kind === 'text' ? '🔗' : '⇄'} ${esc(o.title)}</a></li>`; }).join('')}</ul>` : ''}
      <div class="btns"><button data-k="peek" title="A small window over this view">👁 Peek</button><button data-k="open" title="Open its page">📄 Open</button><button data-k="near" title="Only this and what is near it">◎ Near</button><button data-k="tree" title="See it in the 2D tree">🌳 Tree</button></div>`;
    c.dataset.id = n.id; c.hidden = false;
  }
  function onCard(e) {
    const c = host.querySelector('.mcg-card'), n = nodes.get(c.dataset.id); if (!n) return;
    const go = e.target.closest('[data-go]'); if (go) { const o = nodes.get(go.dataset.go); pick(o); flyTo(o); card(o); return; }
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
    if (k === 'close') card(null);
    if (k === 'peek' && window.MCPeek) MCPeek.show(n.id);
    if (k === 'open') { M().open(n.id); M().view('page'); }
    if (k === 'near') { nearOf(n); bar(); fit(); }
    if (k === 'tree') { M().open(n.id); M().view('tree'); }
  }
  function drawHubs() { const h = host.querySelector('.mcg-hubs'); h.innerHTML = `<h4 title="Weight = links × 2 + notes inside (log) + length">★ The major notes</h4><ol>${hubs.map((n) => `<li data-id="${n.id}" title="${esc(n.title)}: ${n.deg} links, ${n.sub - 1} below"><span>${esc(n.title)}</span><i>${n.weight.toFixed(1)}</i></li>`).join('')}</ol>`; }
  function bar() {
    for (const b of host.querySelectorAll('[data-g]')) b.classList.toggle('on', b.dataset.g === mode);
    for (const b of host.querySelectorAll('[data-l]')) b.classList.toggle('on', b.dataset.l === opt.layout3);
    for (const b of host.querySelectorAll('[data-d]')) b.classList.toggle('on', b.dataset.d === opt.drag3);
    host.classList.toggle('is3d', mode === '3d'); host.querySelector('[data-a=near]').classList.toggle('on', !!nearSet);
    status();
  }
  function status() { const lg = host.querySelector('.mcg-legend'); const lk = edges.filter((e) => e.kind === 'rel' || e.kind === 'text').length;
    lg.innerHTML = `<span>${list.length} notes · ${tops.length} trees &amp; bushes · ${lk} links${matches ? ` · ${matches.size} found` : ''}${nearSet ? ` · near: ${nearSet.size}` : ''}</span><span class="k"><i class="kb"></i>branch</span><span class="k"><i class="kr"></i>connection</span><span class="k"><i class="kt"></i>link in text</span><span class="k"><i class="kc"></i>same note, two places</span>${mode === '3d' && opt.layout3 === 'trees' ? '<span class="k"><i class="ko"></i>roots that meet</span>' : ''}`; }
  function relayout(fresh) {
    if (trees3()) growTrees(); else { seed(mode === '3d'); alpha = 1; }
    const sc = JSON.parse(localStorage.getItem('mindcraft-graph-cam') || 'null');   // come back to the view you left
    if (!fresh && mode === '3d' && sc && sc.layout === opt.layout3) { fly = null; for (const k of ['yaw', 'pitch', 'dist', 'tx', 'ty', 'tz']) if (Number.isFinite(sc[k])) cam[k] = sc[k]; }
    else { fit(); if (!trees3()) setTimeout(fit, 1400); }
    bar();
  }
  function show(m) {
    const changed = m !== mode; mode = m; paused = false;
    const s0 = S().notes.size + '/' + S().branches.size; if (!list.length || !sig.startsWith(s0) || changed) build();
    size(); if (changed || !list.length || list.some((n) => !Number.isFinite(n.x))) relayout(); else { bar(); }
    const cur = nodes.get(M().cur().note); if (cur && !picked) picked = cur;
    frame();
  }
  function pause(p) { paused = p; if (p) { cancelAnimationFrame(raf); clearTimeout(tmo); } }
  window.MCGraph = { mount, show, pause, isMounted: () => !!host, fit, hubs: () => hubs.map((n) => ({ id: n.id, title: n.title, weight: +n.weight.toFixed(2) })), state: () => ({ mode, nodes: list.length, edges: edges.length, layout: opt.layout3 }) };
})();
