(() => {
  const KEY = 'mindcraft.v1';
  const $ = id => document.getElementById(id);
  let db = JSON.parse(localStorage.getItem(KEY) || '{"items":[],"links":[]}');
  let cur = null;
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const item = id => db.items.find(i => i.id === id);

  // [[Title]] in a body creates an automatic "mention" link; manual links are stored separately.
  function mentions(it) {
    const out = [];
    for (const m of it.body.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const t = db.items.find(x => x.title.toLowerCase() === m[1].trim().toLowerCase());
      if (t && t.id !== it.id) out.push(t.id);
    }
    return out;
  }
  function allEdges() {
    const e = db.links.map(l => ({ ...l, auto: false }));
    for (const it of db.items) for (const t of mentions(it)) e.push({ from: it.id, to: t, type: 'mention', auto: true });
    return e;
  }

  function renderList() {
    const q = $('q').value.toLowerCase();
    $('list').innerHTML = '';
    for (const it of db.items.filter(i => (i.title + i.body).toLowerCase().includes(q))) {
      const li = document.createElement('li');
      li.textContent = `${it.title || '(untitled)'} · ${it.kind}`;
      if (it.id === cur) li.className = 'on';
      li.onclick = () => select(it.id);
      $('list').appendChild(li);
    }
  }

  function renderEditor() {
    const it = item(cur);
    $('editor').hidden = !it;
    if (!it) return;
    $('title').value = it.title; $('kind').value = it.kind; $('body').value = it.body;
    $('ltarget').innerHTML = '';
    for (const o of db.items.filter(x => x.id !== cur)) {
      const op = document.createElement('option'); op.value = o.id; op.textContent = o.title || '(untitled)';
      $('ltarget').appendChild(op);
    }
    $('links').innerHTML = '';
    for (const e of allEdges().filter(e => e.from === cur || e.to === cur)) {
      const other = item(e.from === cur ? e.to : e.from);
      if (!other) continue;
      const li = document.createElement('li');
      li.textContent = `${e.type}${e.auto ? ' (auto)' : ''}: ${other.title}`;
      if (!e.auto) {
        const x = document.createElement('button'); x.textContent = '×';
        x.onclick = () => {
          const k = db.links.findIndex(l => l.from === e.from && l.to === e.to && l.type === e.type);
          if (k >= 0) db.links.splice(k, 1);
          save(); render();
        };
        li.appendChild(x);
      }
      $('links').appendChild(li);
    }
  }

  // Simple force layout, run for a fixed number of steps on each render.
  function renderMap() {
    const svg = $('map'), W = svg.clientWidth || 600, H = svg.clientHeight || 400;
    const n = db.items.map((it, i) => ({ id: it.id, t: it.title, x: W / 2 + 120 * Math.cos(i), y: H / 2 + 120 * Math.sin(i), vx: 0, vy: 0 }));
    const idx = Object.fromEntries(n.map(o => [o.id, o]));
    const edges = allEdges().filter(e => idx[e.from] && idx[e.to]);
    for (let s = 0; s < 200; s++) {
      for (const a of n) for (const b of n) if (a !== b) {
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 0.1;
        a.vx += dx / d2 * 800; a.vy += dy / d2 * 800;
      }
      for (const e of edges) {
        const a = idx[e.from], b = idx[e.to], dx = b.x - a.x, dy = b.y - a.y;
        a.vx += dx * 0.01; a.vy += dy * 0.01; b.vx -= dx * 0.01; b.vy -= dy * 0.01;
      }
      for (const a of n) {
        a.vx += (W / 2 - a.x) * 0.002; a.vy += (H / 2 - a.y) * 0.002;
        a.x += a.vx * 0.5; a.y += a.vy * 0.5; a.vx *= 0.6; a.vy *= 0.6;
      }
    }
    const NS = 'http://www.w3.org/2000/svg';
    svg.innerHTML = '';
    const mk = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); svg.appendChild(el); return el; };
    for (const e of edges) {
      const a = idx[e.from], b = idx[e.to];
      mk('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: e.auto ? '#6a7' : '#8ab', 'stroke-dasharray': e.auto ? '4 3' : '' });
    }
    for (const o of n) {
      const c = mk('circle', { cx: o.x, cy: o.y, r: 8, fill: o.id === cur ? '#f90' : '#59f' });
      c.onclick = () => select(o.id);
      mk('text', { x: o.x + 11, y: o.y + 4 }).textContent = o.t;
    }
  }

  function render() { renderList(); renderEditor(); renderMap(); }
  function select(id) { cur = id; render(); }
  function edit(field, v) { const it = item(cur); if (!it) return; it[field] = v; save(); renderList(); renderMap(); }

  $('new').onclick = () => { const it = { id: uid(), title: 'New item', kind: 'note', body: '' }; db.items.push(it); save(); select(it.id); };
  $('q').oninput = renderList;
  $('title').oninput = e => edit('title', e.target.value);
  $('kind').onchange = e => edit('kind', e.target.value);
  $('body').oninput = e => edit('body', e.target.value);
  $('body').onblur = renderEditor;
  $('addlink').onclick = () => {
    const to = $('ltarget').value; if (!to) return;
    db.links.push({ from: cur, to, type: $('ltype').value }); save(); render();
  };
  $('del').onclick = () => {
    db.items = db.items.filter(i => i.id !== cur);
    db.links = db.links.filter(l => l.from !== cur && l.to !== cur);
    cur = null; save(); render();
  };
  $('export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
    a.download = 'mindcraft.json'; a.click();
  };
  $('import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.items) || !Array.isArray(d.links)) throw 0;
      db = d; save(); cur = null; render();
    } catch { alert('Not a MindCraft export'); }
  };
  render();
})();
