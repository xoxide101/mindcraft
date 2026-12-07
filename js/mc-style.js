/* MCStyle: how a note looks in the Tree and the Forest, and the Visio-style tools to change it.
     the look      shape (mind-map, flowchart and other shapes), fill, outline (colour, width, solid/dashed/dotted), text
                   (colour, size, bold, italic), an icon, markers (priority 1-5, progress, symbols), the branch (colour,
                   line: curved/straight/elbow, thickness — these flow down to everything under it unless a note has its
                   own) and a boundary drawn around a note and everything under it
     the theme     the whole forest's look (Forest, Rainbow branches, Pastel, Office, Night, Pen and paper)
     the tools     Shapes stencil (drag a shape onto a note: a new note grows from it in that shape; click one: the picked
                   note takes that shape), Format pane, pop-up galleries (the ribbon and the mini toolbar open the same
                   ones), quick styles, format painter (copy / paste style), clear formatting, undo
   The look is kept as Trilium labels on the note, so it travels in an export and comes back the same:
     mcShape mcFill mcBorder mcBorderStyle mcBorderWidth color (text: Trilium's own label) mcSize mcBold mcItalic mcIcon
     mcMarker (one label per symbol) mcPriority mcProgress mcBranch mcLine mcLineWidth mcBoundary mcBoundaryText
   and the theme as mcTheme on the root note. Every tool is also a command (MCStyle.set / apply / theme…) for an AI. */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEYS = { shape: 'mcShape', fill: 'mcFill', border: 'mcBorder', borderStyle: 'mcBorderStyle', borderWidth: 'mcBorderWidth', ink: 'color', size: 'mcSize', bold: 'mcBold', italic: 'mcItalic', icon: 'mcIcon', priority: 'mcPriority', progress: 'mcProgress', branch: 'mcBranch', line: 'mcLine', lineWidth: 'mcLineWidth', boundary: 'mcBoundary', boundaryText: 'mcBoundaryText' };
  const LOOK = ['shape', 'fill', 'border', 'borderStyle', 'borderWidth', 'ink', 'size', 'bold', 'italic'];
  const LABELS = new Set([...Object.values(KEYS), 'mcMarker', 'mcTheme']);

  // ---------------------------------------------------------------- shapes: [id, name, group, width ×, height ×, text shift]
  const SHAPES = [
    ['pill', 'Pill', 'Mind map', 1, 1], ['rounded', 'Rounded box', 'Mind map', 1, 1.05], ['rect', 'Box', 'Mind map', 1, 1.05],
    ['ellipse', 'Oval', 'Mind map', 1.22, 1.5], ['circle', 'Circle', 'Mind map', 0, 0], ['cloud', 'Cloud', 'Mind map', 1.4, 1.85],
    ['bubble', 'Speech bubble', 'Mind map', 1.05, 1.45, -0.11], ['banner', 'Banner', 'Mind map', 1.18, 1.05],
    ['underline', 'Underlined', 'Mind map', 1, 1], ['plain', 'Just the words', 'Mind map', 1, 1],
    ['process', 'Process', 'Flowchart', 1, 1.1], ['decision', 'Decision', 'Flowchart', 1.55, 1.8], ['terminator', 'Start / end', 'Flowchart', 1.05, 1],
    ['data', 'Data', 'Flowchart', 1.22, 1.05], ['document', 'Document', 'Flowchart', 1, 1.4, -0.07], ['database', 'Database', 'Flowchart', 1, 1.7, 0.07],
    ['hexagon', 'Prepare', 'Flowchart', 1.25, 1.1], ['manualInput', 'Manual input', 'Flowchart', 1, 1.35, 0.06], ['delay', 'Delay', 'Flowchart', 1.15, 1.05],
    ['display', 'Display', 'Flowchart', 1.22, 1.05], ['internalStorage', 'Internal storage', 'Flowchart', 1.08, 1.4, 0.05], ['offPage', 'Off-page link', 'Flowchart', 1, 1.55, -0.12],
    ['subprocess', 'Subprocess', 'Flowchart', 1.2, 1.05],
    ['noteFold', 'Folded note', 'Things', 1.05, 1.25], ['pkg', 'Folder', 'Things', 1.05, 1.45, 0.08], ['component', 'Component', 'Things', 1.15, 1.25], ['card', 'Index card', 'Things', 1.05, 1.5, 0.1],
  ];
  const SHAPE = Object.fromEntries(SHAPES.map((s) => [s[0], { id: s[0], name: s[1], group: s[2], fw: s[3], fh: s[4], ty: s[5] || 0 }]));
  // the outline of a shape w × h, from the top-left corner (the flowchart ones are WBCraft's, so the two apps match)
  function path(shape, w, h) {
    const r = Math.min(h / 2, 36);
    switch (shape) {
      case 'pill': case 'terminator': return `M ${h / 2} 0 H ${w - h / 2} A ${h / 2} ${h / 2} 0 0 1 ${w - h / 2} ${h} H ${h / 2} A ${h / 2} ${h / 2} 0 0 1 ${h / 2} 0 Z`;
      case 'rounded': case 'process': { const q = shape === 'rounded' ? 9 : Math.min(r, 6); return `M ${q} 0 H ${w - q} Q ${w} 0 ${w} ${q} V ${h - q} Q ${w} ${h} ${w - q} ${h} H ${q} Q 0 ${h} 0 ${h - q} V ${q} Q 0 0 ${q} 0 Z`; }
      case 'rect': case 'underline': case 'plain': return `M 0 0 H ${w} V ${h} H 0 Z`;
      case 'ellipse': case 'circle': return `M 0 ${h / 2} A ${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2} A ${w / 2} ${h / 2} 0 1 1 0 ${h / 2} Z`;
      case 'cloud': return `M ${w * 0.24} ${h * 0.86} C ${w * 0.02} ${h * 0.8} ${w * 0.02} ${h * 0.48} ${w * 0.2} ${h * 0.44} C ${w * 0.18} ${h * 0.18} ${w * 0.44} ${h * 0.02} ${w * 0.58} ${h * 0.16} C ${w * 0.7} ${h * 0.02} ${w * 0.94} ${h * 0.12} ${w * 0.92} ${h * 0.34} C ${w * 1.06} ${h * 0.5} ${w * 0.98} ${h * 0.82} ${w * 0.78} ${h * 0.86} Z`;
      case 'bubble': { const b = h * 0.78, q = 9; return `M ${q} 0 H ${w - q} Q ${w} 0 ${w} ${q} V ${b - q} Q ${w} ${b} ${w - q} ${b} H ${w * 0.36} L ${w * 0.2} ${h} L ${w * 0.24} ${b} H ${q} Q 0 ${b} 0 ${b - q} V ${q} Q 0 0 ${q} 0 Z`; }
      case 'banner': return `M 0 0 H ${w} L ${w - h * 0.32} ${h / 2} L ${w} ${h} H 0 L ${h * 0.32} ${h / 2} Z`;
      case 'decision': return `M ${w / 2} 0 L ${w} ${h / 2} L ${w / 2} ${h} L 0 ${h / 2} Z`;
      case 'data': return `M ${w * 0.18} 0 H ${w} L ${w * 0.82} ${h} H 0 Z`;
      case 'document': return `M 0 0 H ${w} V ${h * 0.78} C ${w * 0.7} ${h * 1.02} ${w * 0.46} ${h * 0.6} ${w * 0.22} ${h * 0.86} S ${w * 0.06} ${h * 0.95} 0 ${h * 0.8} Z`;
      case 'database': return `M 0 ${h * 0.14} A ${w / 2} ${h * 0.14} 0 0 1 ${w} ${h * 0.14} V ${h * 0.86} A ${w / 2} ${h * 0.14} 0 0 1 0 ${h * 0.86} Z M 0 ${h * 0.14} A ${w / 2} ${h * 0.14} 0 0 0 ${w} ${h * 0.14}`;
      case 'hexagon': return `M ${w * 0.18} 0 H ${w * 0.82} L ${w} ${h / 2} L ${w * 0.82} ${h} H ${w * 0.18} L 0 ${h / 2} Z`;
      case 'manualInput': return `M 0 ${h * 0.2} L ${w} 0 V ${h} H 0 Z`;
      case 'delay': return `M 0 0 H ${w * 0.62} C ${w * 1.04} ${h * 0.04} ${w * 1.04} ${h * 0.96} ${w * 0.62} ${h} H 0 Z`;
      case 'display': return `M ${w * 0.14} 0 H ${w * 0.84} C ${w * 1.02} ${h * 0.1} ${w * 1.02} ${h * 0.9} ${w * 0.84} ${h} H ${w * 0.14} L 0 ${h / 2} Z`;
      case 'internalStorage': return `M 0 0 H ${w} V ${h} H 0 Z M 0 ${h * 0.2} H ${w} M ${w * 0.1} 0 V ${h}`;
      case 'offPage': return `M 0 0 H ${w} V ${h * 0.68} L ${w / 2} ${h} L 0 ${h * 0.68} Z`;
      case 'subprocess': return `M 0 0 H ${w} V ${h} H 0 Z M ${w * 0.08} 0 V ${h} M ${w * 0.92} 0 V ${h}`;
      case 'noteFold': { const f = Math.min(w, h) * 0.3; return `M 0 0 H ${w - f} L ${w} ${f} V ${h} H 0 Z M ${w - f} 0 V ${f} H ${w}`; }
      case 'pkg': return `M 0 ${h * 0.2} V ${h} H ${w} V ${h * 0.2} Z M 0 ${h * 0.2} V 0 H ${w * 0.4} L ${w * 0.47} ${h * 0.2}`;
      case 'component': return `M ${w * 0.1} 0 H ${w} V ${h} H ${w * 0.1} V ${h * 0.74} H 0 V ${h * 0.58} H ${w * 0.1} V ${h * 0.42} H 0 V ${h * 0.26} H ${w * 0.1} Z`;
      case 'card': return `M 3 0 H ${w - 3} Q ${w} 0 ${w} 3 V ${h - 3} Q ${w} ${h} ${w - 3} ${h} H 3 Q 0 ${h} 0 ${h - 3} V 3 Q 0 0 3 0 Z M 0 ${h * 0.28} H ${w}`;
      default: return path('pill', w, h);
    }
  }
  // how big a note's shape is for its words: the base box (bw × bh) grown so the words fit inside the shape
  function measure(shape, bw, bh) {
    const s = SHAPE[shape] || SHAPE.pill;
    if (shape === 'circle') { const d = Math.max(64, Math.min(150, bw * 0.74)); return { w: d, h: d, room: d * 0.78 }; }
    return { w: bw * s.fw, h: bh * s.fh, room: bw - 8 };
  }

  // ---------------------------------------------------------------- colours, markers, icons, quick styles, themes
  const FILLS = [['#ffffff', 'White'], ['#fff176', 'Yellow'], ['#ff9eb5', 'Pink'], ['#90d5ff', 'Blue'], ['#9ee6b8', 'Green'], ['#ffb87a', 'Orange'], ['#8be8e5', 'Aqua'], ['#cbb7ff', 'Lilac'],
    ['#ffc8a2', 'Peach'], ['#a8c7fa', 'Sky'], ['#ffadc6', 'Rose'], ['#fff59d', 'Lemon'], ['#c5e898', 'Lime'], ['#e8edf2', 'Silver'], ['#e6f2df', 'Leaf'], ['#f4eedc', 'Sand'],
    ['#2b4c9b', 'Navy'], ['#2f7d4a', 'Forest'], ['#a33b2b', 'Brick'], ['#5c2e91', 'Plum'], ['#22303f', 'Charcoal']];
  const LINES = [['#1b1a19', 'Charcoal'], ['#0078d4', 'Blue'], ['#e81123', 'Red'], ['#107c10', 'Green'], ['#f7630c', 'Orange'], ['#8764b8', 'Violet'], ['#00b7c3', 'Teal'], ['#7a5a3a', 'Bark'], ['#8a94a6', 'Grey'], ['#ffffff', 'White']];
  const INKS = [['#1b1a19', 'Charcoal'], ['#485460', 'Slate'], ['#00396b', 'Navy'], ['#0078d4', 'Blue'], ['#c50f1f', 'Red'], ['#107c10', 'Green'], ['#ca5010', 'Orange'], ['#5c2e91', 'Purple'], ['#6b4423', 'Brown'], ['#ffffff', 'White']];
  const BRANCHES = [['#e8590c', 'Orange'], ['#2b8a3e', 'Green'], ['#1971c2', 'Blue'], ['#ae3ec9', 'Violet'], ['#f08c00', 'Amber'], ['#0c8599', 'Teal'], ['#c2255c', 'Raspberry'], ['#5f3dc4', 'Indigo'], ['#9b7b58', 'Bark'], ['#495057', 'Graphite']];
  const PRIORITY = ['#e03131', '#f08c00', '#1971c2', '#2f9e44', '#868e96'];
  const SYMBOLS = [['✅', 'Done'], ['❌', 'No / cancelled'], ['❓', 'Question'], ['❗', 'Important'], ['⭐', 'Star'], ['🚩', 'Flag'], ['💡', 'Idea'], ['❤️', 'Love it'], ['👍', 'Yes / good'], ['👎', 'No / bad'], ['🔥', 'Hot'], ['📌', 'Pinned'],
    ['⚠️', 'Warning'], ['🎯', 'Goal'], ['📅', 'Date'], ['⏳', 'Waiting'], ['👤', 'Person'], ['💰', 'Money'], ['🔒', 'Private'], ['🔗', 'Link'], ['🏁', 'Finish'], ['🙂', 'Happy'], ['🙁', 'Unhappy'], ['🧪', 'Try it']];
  const ICONS = '🌳 🌲 🌱 🌿 🍃 🍀 🌸 🌻 🍎 📁 📂 📄 📝 📚 📖 ✏️ 💡 🧠 ⭐ 🎯 🏠 👤 👥 🤖 💬 📅 ⏰ 🔧 ⚙️ 🔬 🎨 🎵 🎬 📷 🌍 ✈️ 🚗 💰 🛒 🍳 ❤️ 🔥 ⚡ 🔒 🔑 🧩 📌 🏷️ ✅ ❓ 🚀 🏆'.split(' ');
  const QUICK = [
    ['Topic', { shape: 'pill' }], ['Main idea', { shape: 'rounded', fill: '#2b4c9b', ink: '#ffffff', size: 'l', bold: '1' }], ['Idea', { shape: 'cloud', fill: '#fff176' }],
    ['Task', { shape: 'rect', fill: '#ffffff', border: '#0078d4', borderWidth: '2' }], ['Done', { shape: 'pill', fill: '#9ee6b8', border: '#107c10' }], ['Question', { shape: 'decision', fill: '#cbb7ff' }],
    ['Warning', { shape: 'hexagon', fill: '#ff9eb5', border: '#e81123', bold: '1' }], ['Note', { shape: 'noteFold', fill: '#fff59d' }], ['Person', { shape: 'ellipse', fill: '#ffc8a2' }],
    ['Source', { shape: 'database', fill: '#90d5ff' }], ['Heading', { shape: 'underline', size: 'l', bold: '1' }], ['Quiet', { shape: 'plain', ink: '#8a94a6', italic: '1' }],
    ['Say it', { shape: 'bubble', fill: '#e8edf2' }], ['Step', { shape: 'banner', fill: '#ffb87a' }], ['Folder', { shape: 'pkg', fill: '#f4eedc' }], ['Card', { shape: 'card', fill: '#ffffff', border: '#8a94a6' }],
  ];
  const THEMES = [
    ['forest', 'Forest', 'Bark, leaves and ground: the trees as they grow'], ['rainbow', 'Rainbow branches', 'Each big branch its own colour, all the way out'],
    ['pastel', 'Pastel', 'Rainbow branches with notes tinted to match'], ['office', 'Office', 'Crisp boxes and grey lines, like a Visio diagram'],
    ['night', 'Night', 'Dark ground, light words: easy on the eyes'], ['paper', 'Pen and paper', 'Black ink on white, words on lines, no boxes'],
  ];
  const SIZES = [['s', 'Small', 0.85], ['m', 'Normal', 1], ['l', 'Large', 1.25], ['xl', 'Huge', 1.6]];
  const sizeF = (s) => (SIZES.find((x) => x[0] === s) || SIZES[1])[2];
  const mix = (hex, t) => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * t)); return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''); };
  const lum = (hex) => { if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return 1; const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
  const inkFor = (fill) => (lum(fill) < 0.36 ? '#ffffff' : '#1b1a19');

  // ---------------------------------------------------------------- reading and writing the look
  const note = (id) => S().notes.get(id);
  function own(id) {
    const n = note(id); const o = { markers: [] }; if (!n) return o;
    for (const t of n.tags || []) { if (t.name === 'mcMarker') { if (t.value) o.markers.push(t.value); continue; } for (const k in KEYS) if (KEYS[k] === t.name) o[k] = t.value; }
    return o;
  }
  const themeId = () => { const r = note('root'); const t = r && (r.tags || []).find((x) => x.name === 'mcTheme'); return (t && t.value) || 'forest'; };
  // what the grove draws: the note's own look, what flows down its branch, and the theme's defaults
  function computed(id, parent, depth, index, top) {
    const o = own(id), th = themeId(); const c = { ...o, theme: th };
    c.branch = o.branch || (parent && parent.branch) || ((th === 'rainbow' || th === 'pastel') && depth === 1 ? BRANCHES[index % 8][0] : '') || '';
    c.line = o.line || (parent && parent.line) || (th === 'office' ? 'elbow' : th === 'paper' ? 'straight' : 'curve');
    c.lineWidth = o.lineWidth || (parent && parent.lineWidth) || '';
    if (!c.shape) c.shape = top ? (th === 'paper' ? 'underline' : th === 'office' ? 'rect' : 'rounded') : th === 'office' ? 'process' : th === 'paper' ? 'underline' : 'pill';
    if (!c.fill && th === 'pastel' && c.branch && !top) c.fill = mix(c.branch, 0.78);
    if (!c.border && c.branch && !top && th !== 'forest') c.border = c.branch;
    if (!c.ink && c.fill) c.ink = inkFor(c.fill);
    c.f = sizeF(c.size);
    return c;
  }

  // what a tool acts on: the note picked in the Tree or Forest, or else the open note; and how far (scope)
  let scope = localStorage.getItem('mindcraft-style-scope') || 'note';
  function target() {
    const c = M().cur(); const p = M()._pick;
    if (p && (c.view === 'tree' || c.view === 'forest') && note(p.id)) return p;
    return c.note ? { id: c.note, bid: c.branch } : null;
  }
  function targets(sc = scope) {
    const t = target(); if (!t) return [];
    if (sc === 'branch') { const out = new Set(); const walk = (id) => { if (out.has(id) || out.size > 5000) return; out.add(id); for (const b of S().kidsOf(id)) walk(b.note); }; walk(t.id); return [...out]; }
    if (sc === 'level') { const b = t.bid && S().branches.get(t.bid); if (!b) return [t.id]; return S().kidsOf(b.parent).map((x) => x.note); }
    return [t.id];
  }
  const undoStack = [];
  function remember(ids) { undoStack.push(ids.map((id) => ({ id, tags: JSON.parse(JSON.stringify(note(id).tags || [])) }))); if (undoStack.length > 60) undoStack.shift(); }
  function redraw() { M().refresh(); const g = M().grove && M().grove(); if (g) g.refresh(); if (pane && !pane.hidden) drawPane(); }
  // set(patch): change the look of the picked note(s); '' or null takes a setting off
  function set(patch, sc, ids) {
    ids = ids || targets(sc); if (!ids.length) { M().toast('Pick a note first: click it in the Tree or Forest, or open it.'); return; }
    remember(ids);
    for (const id of ids) {
      const n = note(id); if (!n) continue; n.tags = (n.tags || []).filter((t) => !Object.keys(patch).some((k) => KEYS[k] === t.name));
      for (const k in patch) if (KEYS[k] && patch[k] != null && patch[k] !== '') n.tags.push({ name: KEYS[k], value: String(patch[k]) });
      S().saveNote(n);
    }
    redraw();
  }
  function toggleMarker(sym) {
    const ids = targets(); if (!ids.length) return; remember(ids); const on = !own(ids[0]).markers.includes(sym);
    for (const id of ids) { const n = note(id); n.tags = (n.tags || []).filter((t) => !(t.name === 'mcMarker' && t.value === sym)); if (on) n.tags.push({ name: 'mcMarker', value: sym }); S().saveNote(n); }
    redraw();
  }
  function clear(sc) {
    const ids = targets(sc); if (!ids.length) return; remember(ids);
    for (const id of ids) { const n = note(id); n.tags = (n.tags || []).filter((t) => !LABELS.has(t.name) || t.name === 'mcTheme'); S().saveNote(n); }
    redraw(); M().toast('Formatting cleared: back to the theme’s look.');
  }
  function undo() {
    if (M().undo) return M().undo();   // one Undo for everything now (MCStore keeps the steps)
    const last = undoStack.pop(); if (!last) return M().toast('Nothing to undo in the formatting.');
    for (const { id, tags } of last) { const n = note(id); if (n) { n.tags = tags; S().saveNote(n); } }
    redraw(); M().toast('Undone.');
  }
  let painter = null;
  function copyStyle() { const t = target(); if (!t) return; const o = own(t.id); painter = {}; for (const k of [...LOOK, 'icon', 'branch', 'line', 'lineWidth']) painter[k] = o[k] || ''; painter.markers = o.markers; M().toast(`Style copied from “${M().titleOf(t.id)}”: pick another note and Paste style (Ctrl+Shift+V).`); }
  function pasteStyle() {
    if (!painter) return M().toast('Copy a style first (Ctrl+Shift+C on a note).');
    const { markers, ...p } = painter; const ids = targets(); set(p, null, ids);
    for (const id of ids) { const n = note(id); n.tags = n.tags.filter((t) => t.name !== 'mcMarker').concat(markers.map((v) => ({ name: 'mcMarker', value: v }))); S().saveNote(n); }
    redraw();
  }
  function theme(id) {
    const r = note('root'); if (!r) return; r.tags = (r.tags || []).filter((t) => t.name !== 'mcTheme'); if (id && id !== 'forest') r.tags.push({ name: 'mcTheme', value: id });
    S().saveNote(r); redraw(); M().toast(`Theme: ${(THEMES.find((t) => t[0] === id) || THEMES[0])[1]}.`);
  }
  function setScope(s) { scope = s; localStorage.setItem('mindcraft-style-scope', s); if (pane && !pane.hidden) drawPane(); }
  function bigger(d) { const t = target(); if (!t) return; const i = SIZES.findIndex((x) => x[0] === (own(t.id).size || 'm')); const j = Math.max(0, Math.min(SIZES.length - 1, i + d)); set({ size: SIZES[j][0] === 'm' ? '' : SIZES[j][0] }); }
  const flip = (k) => { const t = target(); if (t) set({ [k]: own(t.id)[k] ? '' : '1' }); };

  // ---------------------------------------------------------------- little pictures of shapes and markers
  function shapeSvg(id, w = 46, h = 28, fill = '#fff', stroke = '#5b6b80') {
    const m = id === 'circle' ? { w: h, h } : { w, h }; const d = path(id, m.w - 3, m.h - 3);
    const extra = id === 'underline' ? `<path d="M1.5 ${m.h - 2} H ${m.w - 1.5}" stroke="${stroke}" stroke-width="2.5"/>` : '';
    const body = id === 'underline' || id === 'plain' ? `<text x="${m.w / 2}" y="${m.h / 2 + 4}" text-anchor="middle" font-size="11" fill="${stroke}">Abc</text>` : `<path d="${d}" transform="translate(1.5,1.5)" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>`;
    return `<svg width="${m.w}" height="${m.h}" viewBox="0 0 ${m.w} ${m.h}" aria-hidden="true">${body}${extra}</svg>`;
  }
  const prioritySvg = (p) => `<svg width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="8" fill="${PRIORITY[p - 1]}"/><text x="9" y="13" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${p}</text></svg>`;
  function progressSvg(v) { v = +v; const a = (v / 100) * Math.PI * 2, x = 9 + 7 * Math.sin(a), y = 9 - 7 * Math.cos(a); const arc = v >= 100 ? '<circle cx="9" cy="9" r="7" fill="#2f9e44"/>' : v > 0 ? `<path d="M9 9 L9 2 A7 7 0 ${v > 50 ? 1 : 0} 1 ${x} ${y} Z" fill="#2f9e44"/>` : ''; return `<svg width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7.5" fill="#fff" stroke="#2f9e44" stroke-width="1.4"/>${arc}</svg>`; }

  // ---------------------------------------------------------------- pop-up galleries (the ribbon, the mini toolbar and the pane open the same ones)
  let pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  const sw = (list, act, cur) => `<div class="mcs-sw">${list.map(([c, n]) => `<button data-${act}="${c}" title="${esc(n)} ${c}" class="${cur === c ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>`;
  const moreBtn = (act) => `<button class="mcs-more" data-more="${act}" title="Any colour: the Craft colour tool">🎨 More colours…</button>`;
  function gallery(kind) {
    const t = target(); const o = t ? own(t.id) : { markers: [] };
    switch (kind) {
      case 'shape': return ['Shape', ['Mind map', 'Flowchart', 'Things'].map((g) => `<div class="mcs-h">${g}</div><div class="mcs-shapes">${SHAPES.filter((s) => s[2] === g).map((s) => `<button data-shape="${s[0]}" title="${s[1]}" class="${o.shape === s[0] ? 'on' : ''}">${shapeSvg(s[0])}<span>${s[1]}</span></button>`).join('')}</div>`).join('') + `<button class="mcs-reset" data-shape="">↺ The theme’s shape</button>`];
      case 'fill': return ['Fill', sw(FILLS, 'fill', o.fill) + `<div class="mcs-row"><button class="mcs-reset" data-fill="none" title="Only the outline">▢ No fill</button><button class="mcs-reset" data-fill="">↺ The theme’s fill</button></div>` + moreBtn('fill')];
      case 'border': return ['Outline', sw(LINES, 'border', o.border) + `<div class="mcs-h">Width</div><div class="mcs-row">${[['1', 'Thin'], ['', 'Normal'], ['2.5', 'Thick'], ['4', 'Heavy']].map(([v, n]) => `<button data-bw="${v}" class="${(o.borderWidth || '') === v ? 'on' : ''}">${n}</button>`).join('')}</div><div class="mcs-h">Line</div><div class="mcs-row">${[['', 'Solid ───'], ['dashed', 'Dashed ‒ ‒'], ['dotted', 'Dotted ···'], ['none', 'No outline']].map(([v, n]) => `<button data-bs="${v}" class="${(o.borderStyle || '') === v ? 'on' : ''}">${n}</button>`).join('')}</div>` + moreBtn('border') + `<button class="mcs-reset" data-border="">↺ The theme’s outline</button>`];
      case 'ink': return ['Text', sw(INKS, 'ink', o.ink) + `<div class="mcs-h">Size</div><div class="mcs-row">${SIZES.map(([v, n]) => `<button data-size="${v === 'm' ? '' : v}" class="${(o.size || 'm') === v ? 'on' : ''}">${n}</button>`).join('')}</div><div class="mcs-row"><button data-flip="bold" class="${o.bold ? 'on' : ''}"><b>B</b> Bold</button><button data-flip="italic" class="${o.italic ? 'on' : ''}"><i>I</i> Italic</button></div>` + moreBtn('ink') + `<button class="mcs-reset" data-ink="">↺ Automatic colour</button>`];
      case 'icon': return ['Icon', `<div class="mcs-icons">${ICONS.map((i) => `<button data-icon="${i}" class="${o.icon === i ? 'on' : ''}">${i}</button>`).join('')}</div><div class="mcs-row"><input class="mcs-any" placeholder="Any emoji…" maxlength="8" title="Type or paste any emoji, then Enter"><button class="mcs-reset" data-icon="">↺ Automatic</button></div>`];
      case 'marker': return ['Markers', `<div class="mcs-h">Priority</div><div class="mcs-row">${[1, 2, 3, 4, 5].map((p) => `<button data-prio="${p}" title="Priority ${p}" class="${+o.priority === p ? 'on' : ''}">${prioritySvg(p)}</button>`).join('')}<button data-prio="" title="No priority">✕</button></div><div class="mcs-h">Progress</div><div class="mcs-row">${[0, 25, 50, 75, 100].map((v) => `<button data-prog="${v}" title="${v}% done" class="${o.progress !== undefined && +o.progress === v ? 'on' : ''}">${progressSvg(v)}</button>`).join('')}<button data-prog="" title="No progress">✕</button></div><div class="mcs-h">Symbols (as many as you like)</div><div class="mcs-icons">${SYMBOLS.map(([s, n]) => `<button data-mark="${s}" title="${n}" class="${o.markers.includes(s) ? 'on' : ''}">${s}</button>`).join('')}</div>`];
      case 'branch': return ['Branch', `<p class="mcs-p">The line to this note and everything under it.</p>` + sw(BRANCHES, 'branch', o.branch) + `<div class="mcs-h">Line</div><div class="mcs-row">${[['curve', '⌒ Curved'], ['straight', '／ Straight'], ['elbow', '┐ Elbow']].map(([v, n]) => `<button data-line="${v}" class="${o.line === v ? 'on' : ''}">${n}</button>`).join('')}</div><div class="mcs-h">Thickness</div><div class="mcs-row">${[['thin', 'Thin'], ['', 'By size'], ['thick', 'Thick']].map(([v, n]) => `<button data-lw="${v}" class="${(o.lineWidth || '') === v ? 'on' : ''}">${n}</button>`).join('')}</div>` + moreBtn('branch') + `<button class="mcs-reset" data-branch="" >↺ As the branch above</button>`];
      case 'boundary': return ['Boundary', `<p class="mcs-p">A shape drawn around this note and everything under it, to group them.</p>` + sw(BRANCHES, 'boundary', o.boundary) + `<input class="mcs-btext" placeholder="A name for the group (optional)" value="${esc(o.boundaryText || '')}"><button class="mcs-reset" data-boundary="">✕ No boundary</button>`];
      case 'quick': return ['Quick styles', `<div class="mcs-quick">${QUICK.map(([n, s], i) => `<button data-quick="${i}" title="${n}">${shapeSvg(s.shape, 52, 30, s.fill && s.fill !== 'none' ? s.fill : '#fff', s.border || '#5b6b80')}<span>${n}</span></button>`).join('')}</div><button class="mcs-reset" data-clear="1">🧹 Clear formatting</button>`];
      case 'theme': return ['Theme', `<div class="mcs-themes">${THEMES.map(([id, n, d]) => `<button data-theme="${id}" class="${themeId() === id ? 'on' : ''} th-${id}" title="${esc(d)}"><i></i><b>${n}</b><span>${esc(d)}</span></button>`).join('')}</div>`];
    }
    return ['', ''];
  }
  function menu(kind, anchor, at) {
    closePop(); if (kind !== 'theme' && !target()) return M().toast('Pick a note first: click it in the Tree or Forest, or open it.');
    const [title, html] = gallery(kind); pop = document.createElement('div'); pop.className = 'mcs-pop'; pop.dataset.kind = kind;
    pop.innerHTML = `<div class="mcs-top"><b>${title}</b>${kind !== 'theme' ? scopeHtml() : ''}<button class="mcs-x" data-close="1" title="Close (Esc)">✕</button></div>${html}`;
    document.body.append(pop);
    const r = anchor ? anchor.getBoundingClientRect() : { left: innerWidth / 2 - 150, bottom: 120, top: 120 };
    const pw = pop.offsetWidth, ph = pop.offsetHeight; let x = Math.min(innerWidth - pw - 8, Math.max(8, r.left)), y = r.bottom + 4; if (y + ph > innerHeight - 8) y = Math.max(8, r.top - ph - 4);
    if (at) ({ x, y } = at);   // drawn again after a change: it stays where it was, so the next click lands
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
    wire(pop, () => { if (pop) { const k = pop.dataset.kind, keep = pop.scrollTop; menu(k, null, { x, y }); if (pop) pop.scrollTop = keep; } });
  }
  const scopeHtml = () => `<span class="mcs-scope" title="What the change goes to">${[['note', 'This note'], ['branch', 'It + all under it'], ['level', 'Its level']].map(([v, n]) => `<button data-scope="${v}" class="${scope === v ? 'on' : ''}">${n}</button>`).join('')}</span>`;
  // one click handler for galleries and the pane: data-* says what to change
  function wire(box, again) {
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.close) return closePop();
      if (d.scope !== undefined) { setScope(d.scope); return again(); }
      if (d.shape !== undefined) set({ shape: d.shape });
      else if (d.fill !== undefined) set({ fill: d.fill });
      else if (d.border !== undefined) set({ border: d.border });
      else if (d.bw !== undefined) set({ borderWidth: d.bw });
      else if (d.bs !== undefined) set({ borderStyle: d.bs });
      else if (d.ink !== undefined) set({ ink: d.ink });
      else if (d.size !== undefined) set({ size: d.size });
      else if (d.flip) flip(d.flip);
      else if (d.icon !== undefined) set({ icon: d.icon });
      else if (d.prio !== undefined) set({ priority: d.prio });
      else if (d.prog !== undefined) set({ progress: d.prog });
      else if (d.mark) toggleMarker(d.mark);
      else if (d.branch !== undefined) set({ branch: d.branch });
      else if (d.line) set({ line: d.line });
      else if (d.lw !== undefined) set({ lineWidth: d.lw });
      else if (d.boundary !== undefined) set({ boundary: d.boundary, boundaryText: d.boundary ? (box.querySelector('.mcs-btext') || {}).value || '' : '' }, 'note');
      else if (d.quick) { const s = QUICK[+d.quick][1]; const p = {}; for (const k of LOOK) p[k] = s[k] || ''; set(p); }
      else if (d.clear) clear();
      else if (d.theme) theme(d.theme);
      else if (d.more) {
        if (!window.CraftColorTool) return; const key = d.more; const was = target() && own(target().id)[key];
        const c = await CraftColorTool.open({ value: was || '#4a7bd0', palette: 'auto' }); if (c && c.hex) set({ [key]: c.hex.toLowerCase() });
      } else if (d.cmd && CMDS[d.cmd]) return CMDS[d.cmd](b);
      else return;
      again();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closePop(); return; }
      if (e.key === 'Enter' && e.target.classList.contains('mcs-any') && e.target.value.trim()) { set({ icon: e.target.value.trim() }); again(); }
      if (e.key === 'Enter' && e.target.classList.contains('mcs-btext')) { const o = target() && own(target().id); set({ boundary: (o && o.boundary) || BRANCHES[2][0], boundaryText: e.target.value.trim() }, 'note'); again(); }
    });
  }
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('[data-gallery]')) closePop(); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && pop) closePop(); });

  // ---------------------------------------------------------------- the Format pane (Visio's Format Shape pane)
  let pane = null; const PANE_OPEN = 'mindcraft-format-sections';
  const openSecs = new Set(JSON.parse(localStorage.getItem(PANE_OPEN) || '["quick","shape","fill"]'));
  function showPane(force) {
    if (!pane) {
      pane = document.createElement('aside'); pane.hidden = true; pane.className = 'mcs-pane'; pane.setAttribute('aria-label', 'Format'); document.body.append(pane);
      wire(pane, () => drawPane());
      pane.addEventListener('toggle', (e) => { const d = e.target.closest('details'); if (!d) return; d.open ? openSecs.add(d.dataset.s) : openSecs.delete(d.dataset.s); localStorage.setItem(PANE_OPEN, JSON.stringify([...openSecs])); }, true);
      // move it by its title bar
      pane.addEventListener('pointerdown', (e) => { const h = e.target.closest('.mcs-ph'); if (!h || e.target.closest('button')) return; const r = pane.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top; const mv = (ev) => { pane.style.left = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)) + 'px'; pane.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px'; pane.style.right = 'auto'; }; const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
      S().on((what) => { if (what === 'note' && pane && !pane.hidden && !pane.contains(document.activeElement)) { clearTimeout(showPane.t); showPane.t = setTimeout(drawPane, 150); } });
      addEventListener('mindcraft-pick', () => { if (pane && !pane.hidden) drawPane(); });
    }
    pane.hidden = force === false ? true : force === true ? false : !pane.hidden; if (!pane.hidden) drawPane();
  }
  function drawPane() {
    const t = target(); const secs = [['quick', '✨ Quick styles'], ['shape', '⬭ Shape'], ['fill', '🪣 Fill'], ['border', '▭ Outline'], ['ink', 'A Text'], ['icon', '🙂 Icon'], ['marker', '🚩 Markers'], ['branch', '🌿 Branch'], ['boundary', '⬚ Boundary'], ['theme', '🎨 Theme (the whole forest)']];
    pane.innerHTML = `<div class="mcs-ph"><b>Format</b><span class="mcs-who">${t ? esc(M().iconOf(t.id) + ' ' + M().titleOf(t.id)) : '<i>Pick a note</i>'}</span><button class="mcs-x" data-cmd="closePane" title="Close the Format pane">✕</button></div>
      <div class="mcs-pb">${scopeHtml()}<div class="mcs-row mcs-tools"><button data-cmd="copy" title="Copy this note’s look (Ctrl+Shift+C)">🖌 Copy style</button><button data-cmd="paste" title="Give the picked note(s) the copied look (Ctrl+Shift+V)">📋 Paste style</button><button data-cmd="undo" title="Undo the last formatting change (Ctrl+Z in the Forest)">↶ Undo</button><button data-clear="1" title="Back to the theme’s look">🧹 Clear</button></div>
      ${secs.map(([k, n]) => `<details data-s="${k}" ${openSecs.has(k) ? 'open' : ''}><summary>${n}</summary>${gallery(k)[1]}</details>`).join('')}</div>`;
  }
  const CMDS = { closePane: () => showPane(false), copy: copyStyle, paste: pasteStyle, undo };

  // ---------------------------------------------------------------- the Shapes stencil: drag a shape onto a note to grow a new one
  function stencil(wrap) {
    if (wrap.querySelector('.mcs-stencil')) return;
    const st = document.createElement('div'); st.className = 'mcs-stencil' + (localStorage.getItem('mindcraft-stencil-names') === '1' ? '' : ' compact') + (localStorage.getItem('mindcraft-stencil') === 'min' || (localStorage.getItem('mindcraft-stencil') == null && wrap.clientWidth < 700) ? ' min' : '');
    const items = [...QUICK.map(([n, s], i) => ({ k: 'q' + i, name: n, group: 'Quick styles', s })), ...SHAPES.map((s) => ({ k: 's' + s[0], name: s[1], group: s[2], s: { shape: s[0] } }))];
    st.innerHTML = `<div class="mcs-sh"><b title="Drag a shape onto a note: a new note grows from it in that shape. Click one: the picked note takes it.">🔷 Shapes</b><span><button class="mcs-names" title="Show or hide the names under the shapes">Aa</button> <button class="mcs-min" title="Fold or unfold the Shapes panel">◀</button></span></div><input class="mcs-find" type="search" placeholder="Search ${items.length} shapes…"><div class="mcs-list"></div>`;
    wrap.append(st);
    const list = st.querySelector('.mcs-list');
    const draw = (q = '') => { q = q.toLowerCase(); let out = '', g = ''; for (const it of items) { if (q && !it.name.toLowerCase().includes(q) && !it.group.toLowerCase().includes(q)) continue; if (it.group !== g) { g = it.group; out += `<div class="mcs-h">${g}</div>`; } out += `<button data-k="${it.k}" title="${esc(it.name)}: drag onto a note for a new one in this shape, or click to give it to the picked note">${shapeSvg(it.s.shape, 44, 26, it.s.fill && it.s.fill !== 'none' ? it.s.fill : '#fff', it.s.border || '#5b6b80')}<span>${esc(it.name)}</span></button>`; } list.innerHTML = out || '<p class="mcs-p">No shape by that name.</p>'; };
    draw();
    st.querySelector('.mcs-find').addEventListener('input', (e) => draw(e.target.value));
    st.querySelector('.mcs-names').addEventListener('click', () => { st.classList.toggle('compact'); localStorage.setItem('mindcraft-stencil-names', st.classList.contains('compact') ? '0' : '1'); refit(); });
    const refit = () => { const g = M().grove && M().grove(); if (g) setTimeout(() => g.fit(300), 30); };
    st.querySelector('.mcs-min').addEventListener('click', () => { st.classList.toggle('min'); localStorage.setItem('mindcraft-stencil', st.classList.contains('min') ? 'min' : 'open'); refit(); });
    st.querySelector('.mcs-sh b').addEventListener('click', () => { if (st.classList.contains('min')) { st.classList.remove('min'); localStorage.setItem('mindcraft-stencil', 'open'); refit(); } });
    const look = (it) => { const p = {}; for (const k of LOOK) p[k] = it.s[k] || ''; return it.k[0] === 's' ? { shape: it.s.shape } : p; };
    // drag with the pointer (the canvas uses pointer events too, so no HTML drag and drop)
    list.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button[data-k]'); if (!b || e.button) return; e.preventDefault();
      const it = items.find((x) => x.k === b.dataset.k); const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
      const mv = (ev) => {
        if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        if (!ghost) { ghost = document.createElement('div'); ghost.className = 'mcs-ghost'; ghost.innerHTML = shapeSvg(it.s.shape, 70, 40, it.s.fill && it.s.fill !== 'none' ? it.s.fill : '#fff', it.s.border || '#5b6b80') + `<span></span>`; document.body.append(ghost); }
        ghost.style.left = ev.clientX + 8 + 'px'; ghost.style.top = ev.clientY + 8 + 'px';
        const g = document.elementsFromPoint(ev.clientX, ev.clientY).map((x) => x.closest && x.closest('g.n')).find(Boolean);
        if (over && over !== g) over.classList.remove('drop'); over = g || null; if (over) over.classList.add('drop');
        const inMap = document.elementsFromPoint(ev.clientX, ev.clientY).some((x) => x.classList && x.classList.contains('mc-grove'));
        ghost.querySelector('span').textContent = over ? `＋ New ${it.name.toLowerCase()} inside “${M().titleOf(S().branches.get(over.dataset.k).note)}”` : inMap ? '＋ New note in your tree' : '';
      };
      const up = (ev) => {
        removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (over) over.classList.remove('drop');
        if (!ghost) { set(look(it)); return; }   // a click: the picked note takes this shape
        ghost.remove();
        const inMap = document.elementsFromPoint(ev.clientX, ev.clientY).some((x) => x.classList && x.classList.contains('mc-grove'));
        const parent = over ? S().branches.get(over.dataset.k).note : inMap ? (M().myTree() || {}).id : null; if (!parent) return;
        const pk = over ? over.dataset.k : (S().placesOf(parent)[0] || {}).id;
        M().ask(`A new note inside “${M().titleOf(parent)}”, as ${it.name.toLowerCase()}`, '', (title) => {
          if (title == null) return; const n = S().newNote({ title: title.trim() || it.name }); const p = look(it);
          for (const k in p) if (p[k]) n.tags.push({ name: KEYS[k], value: p[k] }); S().saveNote(n); const nb = S().place(n.id, parent); S().saveTree();
          const gr = M().grove && M().grove(); if (gr && pk) gr.unfold(pk); M().drawTree(); if (gr) { gr.refresh(); setTimeout(() => gr.select(nb.id), 300); }
          M()._pick = { id: n.id, bid: nb.id };
        });
      };
      addEventListener('pointermove', mv); addEventListener('pointerup', up);
    });
  }

  window.MCStyle = { KEYS, SHAPES, SHAPE, path, measure, own, computed, themeId, inkFor, mix, sizeF, PRIORITY, prioritySvg, progressSvg, isStyleTag: (n) => LABELS.has(n),
    target, set, toggleMarker, clear, undo, copyStyle, pasteStyle, theme, setScope, bigger, flip, menu, closePop, showPane, stencil, scope: () => scope, THEMES, QUICK, FILLS, BRANCHES, SYMBOLS };
})();
