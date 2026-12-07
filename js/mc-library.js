/* MCLibrary: the forest as a library.
     each tree       a bookcase (a bush, from outside sources, is a donated collection: lighter wood)
     a big branch    a shelf, named on its edge          a note        a book: its spine, thicker the longer it is
     a note with notes inside   a boxed set: its books held together; click the box to open it on a shelf of its own
     notes straight under the tree   the shelf of loose books
   Flat: the cases side by side.  Walk in: you stand in a round reading room, the cases around you (drag, ‹ ›, arrow keys).
     click a book = pick it (the reading desk shows it: Peek, Open)   double-click = open   right-click = the note menu */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const O = Object.assign({ room: false, sort: 'tree' }, JSON.parse(localStorage.getItem('mindcraft-library') || '{}'));
  const save = () => localStorage.setItem('mindcraft-library', JSON.stringify(O));
  let host = null, find = '', sel = null, angle = 0, openSets = new Set(), spin = null;
  const note = (id) => S().notes.get(id);
  const kids = (id) => S().kidsOf(id).filter((b) => { const n = note(b.note); return n && !n.trashed; });
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const len = (n) => (n.html || '').replace(/<[^>]+>/g, '').length;
  function sorted(list) {
    const k = { title: (b) => (note(b.note).title || '').toLowerCase(), length: (b) => -len(note(b.note)), changed: (b) => -(Date.parse(note(b.note).modified || 0) || 0) }[O.sort];
    return k ? [...list].sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0)) : list;
  }
  function spineColour(n, shelfHue) {
    const own = window.MCStyle ? MCStyle.own(n.id) : {}; if (own.fill) return own.fill; if (own.branch) return own.branch;
    const h = hash(n.id); const hue = (shelfHue + (h % 50) - 25 + 360) % 360; return `hsl(${hue},${35 + (h >> 8) % 30}%,${30 + (h >> 16) % 22}%)`;
  }
  function book(b, hue, extra = '') {
    const n = note(b.note); const L = len(n), h = hash(n.id);
    const w = Math.round(16 + Math.min(30, Math.sqrt(L) / 4)), ht = 112 + (h % 34), col = spineColour(n, hue);
    const marks = (n.tags || []).filter((t) => t.name === 'mcMarker').map((t) => t.value).join('');
    const hit = find && (n.title || '').toLowerCase().includes(find);
    return `<div class="mcl-book${sel === b.id ? ' sel' : ''}${find ? (hit ? ' hit' : ' dim') : ''}${extra}" data-b="${b.id}" tabindex="-1" style="width:${w}px;height:${ht}px;--c:${col}" title="${esc(n.title || 'Untitled')}${L ? ` · ${L.toLocaleString()} characters` : ' · empty'}${S().placesOf(n.id).length > 1 ? ' · also on another shelf' : ''}"><span class="t">${esc(n.title || 'Untitled')}</span>${marks ? `<i class="mk">${esc(marks)}</i>` : ''}<i class="band"></i></div>`;
  }
  function boxSet(b, hue) {
    const n = note(b.note); const inside = kids(n.id); const open = openSets.has(b.id);
    const shown = inside.slice(0, 10); const hit = find && ((n.title || '').toLowerCase().includes(find) || inside.some((k) => (note(k.note).title || '').toLowerCase().includes(find)));
    return `<div class="mcl-set${open ? ' open' : ''}${sel === b.id ? ' sel' : ''}${find ? (hit ? ' hit' : ' dim') : ''}" data-set="${b.id}" data-b="${b.id}" title="${esc(n.title)}: a set of ${inside.length} — click to ${open ? 'close' : 'open'} it on its own shelf"><div class="spines">${shown.map((k) => { const kn = note(k.note); return `<i style="--c:${spineColour(kn, hue)};height:${100 + hash(kn.id) % 20}px"></i>`; }).join('')}</div><span class="lbl">${esc(n.title || 'Untitled')}<b>${inside.length}</b></span></div>`;
  }
  function shelfRow(items, hue) {
    const max = 160; const parts = sorted(items).slice(0, max).map((b) => kids(b.note).length ? boxSet(b, hue) : book(b, hue));
    return parts.join('') + (items.length > max ? `<span class="more">+${items.length - max} more</span>` : '');
  }
  function shelf(label, items, hue, bid, depth = 0) {
    let h = `<div class="mcl-shelf" style="--d:${depth}"><div class="row">${items.length ? shelfRow(items, hue) : '<span class="empty">empty shelf</span>'}</div><div class="plank">${bid ? `<a data-label="${bid}" title="Open this shelf’s note">${esc(label)}</a>` : `<span>${esc(label)}</span>`}<em>${items.length}</em></div></div>`;
    for (const b of items) if (openSets.has(b.id) && kids(b.note).length) h += shelf('▸ ' + (note(b.note).title || 'Untitled'), kids(b.note), (hue + 25) % 360, b.id, depth + 1);
    return h;
  }
  function bookcase(tb, i) {
    const t = note(tb.note); const hue = (i * 137.5 + 20) % 360; const bush = M().isBush(t.id); const top = kids(t.id);
    const shelves = top.filter((b) => kids(b.note).length > 0), loose = top.filter((b) => !kids(b.note).length);
    let count = 0; const walk = (id, g = 0) => { for (const b of kids(id)) { count++; if (g < 30) walk(b.note, g + 1); } }; walk(t.id);
    return `<section class="mcl-case${bush ? ' bush' : ''}" data-case="${i}" data-top="${t.id}"><header data-face="${i}" title="${esc(t.title)}: ${count} notes"><span class="ic">${M().iconOf(t.id)}</span>${esc(t.title || 'Untitled')}<small>${bush ? 'collection · ' : ''}${count} book${count === 1 ? '' : 's'}</small></header>
      <div class="inside">${shelves.map((b) => shelf(note(b.note).title || 'Untitled', kids(b.note), hue, b.id)).join('')}${loose.length ? shelf('Loose books', loose, hue, null) : ''}${!top.length ? '<p class="bare">No books yet.</p>' : ''}</div></section>`;
  }
  function mount(el) {
    host = el;
    el.innerHTML = `<div class="mcl-bar"><span class="mcl-modes" role="group" aria-label="Show as"><button data-mode="flat" title="The bookcases side by side">📚 Shelves</button><button data-mode="room" title="Walk in: a round reading room with the bookcases around you">🏛 Walk in</button></span>
      <span class="mcl-turn"><button data-turn="-1" title="Turn left (←)">‹</button><button data-turn="1" title="Turn right (→)">›</button></span>
      <label title="How the books stand on each shelf">Order <select data-sort><option value="tree">as in the tree</option><option value="title">A to Z</option><option value="length">longest first</option><option value="changed">newest first</option></select></label>
      <input type="search" class="mcl-find" placeholder="Find a book…" title="Light up the books whose title matches">
      <span class="mcl-count"></span></div>
      <div class="mcl-hall" tabindex="0"><div class="mcl-room"></div></div>
      <div class="mcl-desk" hidden></div>`;
    el.querySelector('[data-sort]').value = O.sort;
    el.querySelector('[data-sort]').addEventListener('change', (e) => { O.sort = e.target.value; save(); draw(); });
    el.querySelector('.mcl-find').addEventListener('input', (e) => { find = e.target.value.trim().toLowerCase(); draw(); });
    el.addEventListener('click', onClick); el.addEventListener('dblclick', onDbl);
    el.addEventListener('contextmenu', (e) => { const r = e.target.closest('[data-b]'); if (!r || !M().rowMenu) return; e.preventDefault(); pick(r.dataset.b); M().rowMenu(r.dataset.b, e.clientX, e.clientY); });
    const hall = el.querySelector('.mcl-hall');
    hall.addEventListener('keydown', (e) => { if (!O.room) return; if (e.key === 'ArrowLeft') turn(-1); else if (e.key === 'ArrowRight') turn(1); else return; e.preventDefault(); });
    hall.addEventListener('pointerdown', (e) => { if (!O.room || e.target.closest('[data-b],[data-label],header')) return; spin = { x: e.clientX, a: angle }; hall.setPointerCapture(e.pointerId); hall.classList.add('turning'); });
    hall.addEventListener('pointermove', (e) => { if (!spin) return; angle = spin.a - (e.clientX - spin.x) * 0.18; place(); });
    const end = () => { if (!spin) return; spin = null; hall.classList.remove('turning'); };
    hall.addEventListener('pointerup', end); hall.addEventListener('pointercancel', end);
    hall.addEventListener('wheel', (e) => { if (!O.room) return; e.preventDefault(); angle += (e.deltaY + e.deltaX) * 0.05; place(); }, { passive: false });
  }
  const cases = () => M().tops().map((id) => S().placesOf(id).find((b) => b.parent === 'root')).filter(Boolean);
  function draw() {
    if (!host) return;
    const cs = cases(); const room = host.querySelector('.mcl-room');
    room.innerHTML = cs.map((b, i) => bookcase(b, i)).join('') || '<p class="bare">No trees yet.</p>';
    host.classList.toggle('walk', !!O.room);
    for (const b of host.querySelectorAll('[data-mode]')) b.classList.toggle('on', (b.dataset.mode === 'room') === !!O.room);
    const books = room.querySelectorAll('.mcl-book').length, sets = room.querySelectorAll('.mcl-set').length;
    host.querySelector('.mcl-count').textContent = `${cs.length} case${cs.length === 1 ? '' : 's'} · ${books} books · ${sets} sets${find ? ` · ${room.querySelectorAll('.hit').length} found` : ''}`;
    place(); desk();
  }
  function place() {   // the reading room: cases on a circle around you
    const room = host.querySelector('.mcl-room'); const list = [...room.querySelectorAll('.mcl-case')];
    if (!O.room) { room.style.transform = ''; for (const c of list) { c.style.transform = ''; c.classList.remove('back'); } return; }
    const n = Math.max(list.length, 6), step = 360 / n, R = Math.max(620, n * 560 / (2 * Math.PI));
    room.style.setProperty('--R', R + 'px');
    room.style.transform = `translateZ(${R * 0.62}px) rotateY(${angle}deg)`;
    list.forEach((c, i) => { c.style.transform = `rotateY(${-i * step}deg) translateZ(${-R}px)`; let d = ((i * step - angle) % 360 + 540) % 360 - 180; c.classList.toggle('back', Math.abs(d) > 100); c.classList.toggle('facing', Math.abs(d) < step / 2); });
  }
  function turn(dir) { const n = Math.max(host.querySelectorAll('.mcl-case').length, 6); const step = 360 / n; angle = Math.round(angle / step) * step + dir * step; place(); }
  function faceCase(i) { const n = Math.max(host.querySelectorAll('.mcl-case').length, 6); angle = i * (360 / n); place(); }
  function pick(bid) { sel = bid; const b = S().branches.get(bid); M()._pick = b ? { id: b.note, bid } : null; dispatchEvent(new CustomEvent('mindcraft-pick')); for (const x of host.querySelectorAll('.sel')) x.classList.remove('sel'); for (const x of host.querySelectorAll(`[data-b="${bid}"]`)) x.classList.add('sel'); desk(); }
  function desk() {
    const d = host.querySelector('.mcl-desk'); const b = sel && S().branches.get(sel); const n = b && note(b.note); if (!n) { d.hidden = true; return; }
    const text = (n.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const path = S().pathOf(b).map((p) => p.title).join(' › ');
    d.innerHTML = `<div class="cover" style="--c:${spineColour(n, 0)}">${esc(M().iconOf(n.id))}</div><div class="txt"><b>${esc(n.title || 'Untitled')}</b><small>${esc(path)}</small><p>${esc(text.slice(0, 260))}${text.length > 260 ? '…' : text ? '' : '<i>An empty page.</i>'}</p></div>
      <div class="btns"><button data-k="peek" title="Read it in a small window (Space)">👁 Peek</button><button data-k="open" title="Open its page (double-click)">📄 Open</button><button data-k="close" title="Put it back">×</button></div>`;
    d.hidden = false;
  }
  function onClick(e) {
    const m = e.target.closest('[data-mode]'); if (m) { O.room = m.dataset.mode === 'room'; save(); draw(); host.querySelector('.mcl-hall').focus({ preventScroll: true }); return; }
    const t = e.target.closest('[data-turn]'); if (t) { if (!O.room) { O.room = true; save(); draw(); } turn(+t.dataset.turn); return; }
    const k = e.target.closest('.mcl-desk [data-k]'); if (k) { const b = S().branches.get(sel); if (!b) return; if (k.dataset.k === 'peek' && window.MCPeek) MCPeek.show(b.note); if (k.dataset.k === 'open') { M().openBranch(b.id); M().view('page'); } if (k.dataset.k === 'close') { sel = null; draw(); } return; }
    const lb = e.target.closest('[data-label]'); if (lb) { pick(lb.dataset.label); return; }
    const f = e.target.closest('header[data-face]'); if (f && O.room) { faceCase(+f.dataset.face); return; }
    const s = e.target.closest('[data-set]'); if (s) { const id = s.dataset.set; openSets.has(id) ? openSets.delete(id) : openSets.add(id); sel = id; draw(); return; }
    const bk = e.target.closest('.mcl-book'); if (bk) pick(bk.dataset.b);
  }
  function onDbl(e) { const r = e.target.closest('.mcl-book,[data-label]'); if (!r) return; const bid = r.dataset.b || r.dataset.label; M().openBranch(bid); M().view('page'); }
  addEventListener('keydown', (e) => { if (!host || host.hidden || host.closest('[hidden]') || e.target.closest('input,select,textarea,[contenteditable]')) return; if (e.key === ' ' && sel && host.contains(document.activeElement)) { const b = S().branches.get(sel); if (b && window.MCPeek) { e.preventDefault(); MCPeek.show(b.note); } } });
  window.MCLibrary = { mount, draw, isMounted: () => !!host, turn: (d) => turn(d), state: () => ({ room: !!O.room, angle, cases: host ? host.querySelectorAll('.mcl-case').length : 0 }) };
})();
