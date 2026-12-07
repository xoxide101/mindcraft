/* MCFolders: the Folders view, organised like Trilium's tree or a file explorer.
   Left: the folders (every note that has notes inside), the way to the open one unfolded. Right: what is inside the open
   folder, as a details list (sort by any column) or as big icons. A path bar with Back and Up, ＋ Folder and ＋ Note,
   a filter box, a status line.
     click        pick it (the Format tab and the mini tools act on it)      double-click / Enter   go in (or open a note)
     Space        peek at it              F2  rename        Delete  to Trash        Backspace / Alt+↑  up one folder
     drag a row onto a folder (left or right): move it there; with Ctrl: also put it there (it stays here too)
     right-click  the same menu as the outline */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const OPEN = 'mindcraft-folders-open';
  let host = null, sel = null, filter = '', history = [];
  let sortBy = localStorage.getItem('mindcraft-folders-sort') || 'pos', dir = +(localStorage.getItem('mindcraft-folders-dir') || 1);
  let mode = localStorage.getItem('mindcraft-folders-mode') || 'details';
  const opened = new Set(JSON.parse(localStorage.getItem(OPEN) || '[]'));
  const saveOpen = () => localStorage.setItem(OPEN, JSON.stringify([...opened].slice(-2000)));
  const note = (id) => S().notes.get(id);
  const kids = (id) => S().kidsOf(id);
  const isFolder = (id) => kids(id).length > 0;
  const icon = (id) => { const n = note(id); const own = (n.tags || []).find((t) => t.name === 'mcIcon'); if (own && own.value) return own.value; if (M().isTree(id) || M().isBush(id)) return M().iconOf(id); return isFolder(id) ? '📁' : '📄'; };
  const when = (iso) => { if (!iso) return ''; const d = new Date(iso); const today = new Date(); return d.toDateString() === today.toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(); };
  const marks = (n) => { const t = n.tags || []; const pr = t.find((x) => x.name === 'mcPriority'), pg = t.find((x) => x.name === 'mcProgress'); return [pr ? `<i class="pr p${esc(pr.value)}" title="Priority ${esc(pr.value)}">${esc(pr.value)}</i>` : '', pg ? `<i class="pg" title="${esc(pg.value)}% done">${esc(pg.value)}%</i>` : '', esc(t.filter((x) => x.name === 'mcMarker').map((x) => x.value).join(''))].join(''); };
  const userTags = (n) => (n.tags || []).filter((t) => !['tree', 'bush'].includes(t.name) && !(window.MCStyle && MCStyle.isStyleTag(t.name))).map((t) => '#' + t.name).slice(0, 3).join(' ');

  function mount(el) {
    host = el;
    el.innerHTML = `<div class="mcf-bar"><button data-f="back" title="Back (Alt+←)">⬅</button><button data-f="up" title="Up one folder (Backspace)">⮤</button><nav class="mcf-path" aria-label="Where you are"></nav>
      <button data-f="newf" title="A new folder here">＋ 📁 Folder</button><button data-f="newn" title="A new note here">＋ 📄 Note</button>
      <input class="mcf-filter" type="search" placeholder="Filter this folder…" title="Show only what matches">
      <span class="mcf-modes" role="group" aria-label="Show as"><button data-m="details" title="Details: a list you can sort">☰</button><button data-m="icons" title="Big icons">▦</button></span></div>
      <div class="mcf-split"><nav class="mcf-tree" aria-label="Folders" tabindex="0"></nav><section class="mcf-list" tabindex="0" aria-label="What is inside"></section></div><div class="mcf-status"></div>`;
    el.addEventListener('click', onClick); el.addEventListener('dblclick', onDbl); el.addEventListener('keydown', onKey); el.addEventListener('contextmenu', onMenu);
    el.querySelector('.mcf-filter').addEventListener('input', (e) => { filter = e.target.value.trim().toLowerCase(); drawList(); });
    el.addEventListener('dragstart', (e) => { const r = e.target.closest('[data-b]'); if (!r) return; e.dataTransfer.setData('text/x-mc-branch', r.dataset.b); e.dataTransfer.effectAllowed = 'copyMove'; });
    el.addEventListener('dragover', (e) => { const t = dropTarget(e); for (const x of el.querySelectorAll('.drop')) x.classList.remove('drop'); if (t) { e.preventDefault(); t.el.classList.add('drop'); e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move'; } });
    el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) for (const x of el.querySelectorAll('.drop')) x.classList.remove('drop'); });
    el.addEventListener('drop', (e) => {
      const t = dropTarget(e); for (const x of el.querySelectorAll('.drop')) x.classList.remove('drop'); if (!t) return; e.preventDefault();
      const bid = e.dataTransfer.getData('text/x-mc-branch'); const b = S().branches.get(bid); if (!b || b.note === t.id || S().isInside(t.id, b.note)) return M().toast('Not inside itself.');
      if (e.ctrlKey || e.altKey) { if (kids(t.id).some((x) => x.note === b.note)) return M().toast('It is already there.'); S().place(b.note, t.id); M().toast(`Now also in “${M().titleOf(t.id)}”.`); }
      else { b.parent = t.id; b.pos = 99999; S().saveTree(); M().toast(`Moved into “${M().titleOf(t.id)}”.`); }
      M().drawTree(); draw();
    });
  }
  function dropTarget(e) { const r = e.target.closest('[data-b]'); if (!r) return null; const b = S().branches.get(r.dataset.b); if (!b) return null; const dragged = null; return { el: r, id: b.note, dragged }; }

  // the folder that is shown: the open note, or the folder it is in when it has nothing inside
  function folder() {
    const c = M().cur(); if (!c.note) return null; const b = S().branches.get(c.branch);
    if (isFolder(c.note) || !b || b.parent === 'root') return { id: c.note, bid: c.branch };
    const pb = S().placesOf(b.parent)[0]; if (sel == null) sel = c.branch; return pb ? { id: b.parent, bid: pb.id } : { id: c.note, bid: c.branch };
  }
  function draw() { if (!host) return; drawTreePane(); drawList(); }
  function drawTreePane() {
    const f = folder(); const nav = host.querySelector('.mcf-tree');
    // unfold the way to the shown folder
    if (f) { let b = S().branches.get(f.bid), g = 0; while (b && g++ < 64) { opened.add(b.id); if (b.parent === 'root') break; b = S().placesOf(b.parent)[0]; } }
    const row = (bid, id, depth) => {
      const fk = kids(id).filter((x) => isFolder(x.note)); const open = opened.has(bid);
      let h = `<div class="mcf-node${f && f.bid === bid ? ' on' : ''}" data-b="${bid}" draggable="true" style="padding-left:${6 + depth * 14}px" title="${esc(M().titleOf(id))}"><span class="tw" data-tw="${bid}">${fk.length ? (open ? '▾' : '▸') : ''}</span><span class="ic">${icon(id)}</span><span class="tt">${esc(M().titleOf(id))}</span></div>`;
      if (open && depth < 40) for (const k of fk) h += row(k.id, k.note, depth + 1);
      return h;
    };
    const tops = M().grove ? null : null; // (tops come from the store: the root's notes in the forest's order)
    nav.innerHTML = S().kidsOf('root').map((b) => row(b.id, b.note, 0)).join('');
    const on = nav.querySelector('.on'); if (on && !isVisible(on, nav)) on.scrollIntoView({ block: 'center' });
  }
  const isVisible = (el, box) => { const r = el.getBoundingClientRect(), q = box.getBoundingClientRect(); return r.top >= q.top && r.bottom <= q.bottom; };
  function items() {
    const f = folder(); if (!f) return [];
    let list = kids(f.id).map((b, i) => { const n = note(b.note); return { b, n, i, inside: kids(n.id).length }; });
    if (filter) list = list.filter((x) => (x.n.title || '').toLowerCase().includes(filter) || userTags(x.n).toLowerCase().includes(filter));
    const k = { pos: (x) => x.i, name: (x) => (x.n.title || '').toLowerCase(), inside: (x) => x.inside, changed: (x) => x.n.modified || '' }[sortBy] || ((x) => x.i);
    list.sort((a, b) => { const A = k(a), B = k(b); if (sortBy !== 'pos' && (a.inside > 0) !== (b.inside > 0)) return a.inside > 0 ? -1 : 1; return (A < B ? -1 : A > B ? 1 : 0) * dir; });
    return list;
  }
  function drawList() {
    const f = folder(); const box = host.querySelector('.mcf-list'); if (!f) { box.innerHTML = '<p class="mcf-empty">Open a note to see what is inside.</p>'; return; }
    // the path bar
    const path = S().pathOf(S().branches.get(f.bid));
    host.querySelector('.mcf-path').innerHTML = path.map((n, i) => `<a data-path="${i}" title="Go to ${esc(n.title)}">${esc(i === 0 ? M().iconOf(n.id) + ' ' : '')}${esc(n.title || 'Untitled')}</a>`).join('<span>›</span>');
    host.querySelector('.mcf-path')._path = path;
    for (const b of host.querySelectorAll('.mcf-modes button')) b.classList.toggle('on', b.dataset.m === mode);
    const list = items();
    const head = (k, label) => `<th data-sort="${k}" class="${sortBy === k ? 'on' : ''}" title="Sort by ${label.toLowerCase()}">${label}${sortBy === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    if (!list.length) box.innerHTML = `<p class="mcf-empty">${filter ? 'Nothing here matches.' : `“${esc(M().titleOf(f.id))}” has nothing inside yet.`} <button data-f="newn">＋ New note here</button></p>`;
    else if (mode === 'icons') box.innerHTML = `<div class="mcf-icons">${list.map(({ b, n, inside }) => `<div class="mcf-tile${sel === b.id ? ' sel' : ''}${b.pencil ? ' pencil' : ''}" data-b="${b.id}" draggable="true" title="${esc(n.title || 'Untitled')}${inside ? ` — ${inside} inside` : ''}"><span class="big">${icon(n.id)}</span><span class="nm">${esc(n.title || 'Untitled')}</span><span class="mk">${marks(n)}</span></div>`).join('')}</div>`;
    else box.innerHTML = `<table class="mcf-table"><thead><tr>${head('pos', '#')}${head('name', 'Name')}${head('inside', 'Inside')}${head('changed', 'Changed')}<th>Marks</th><th>Tags</th></tr></thead><tbody>${list.map(({ b, n, i, inside }) => `<tr class="${sel === b.id ? 'sel' : ''}${b.pencil ? ' pencil' : ''}" data-b="${b.id}" draggable="true"${b.pencil ? ' title="Pencilled in: suggested, not settled. ✓ keeps it here, ✕ says no"' : ''}><td class="dim">${i + 1}</td><td class="nm"><span class="ic">${icon(n.id)}</span> ${esc(n.title || 'Untitled')}${b.pencil ? ` <span class="pen-act"><button data-pok="${b.id}" title="Keep it here (commit)">✓</button><button data-pno="${b.id}" title="Not here (it learns)">✕</button></span>` : ''}${S().placesOf(n.id).length > 1 ? ' <span class="cl" title="Also lives in another place">⇄</span>' : ''}</td><td>${inside || ''}</td><td class="dim">${when(n.modified)}</td><td class="mk">${marks(n)}</td><td class="dim">${esc(userTags(n))}</td></tr>`).join('')}</tbody></table>`;
    const folders = list.filter((x) => x.inside).length;
    host.querySelector('.mcf-status').textContent = `${list.length} item${list.length === 1 ? '' : 's'} · ${folders} folder${folders === 1 ? '' : 's'} · ${list.length - folders} note${list.length - folders === 1 ? '' : 's'}${sel && S().branches.get(sel) ? ' · picked: ' + M().titleOf(S().branches.get(sel).note) : ''}`;
  }
  function pick(bid) { sel = bid; const b = S().branches.get(bid); M()._pick = b ? { id: b.note, bid } : null; dispatchEvent(new CustomEvent('mindcraft-pick')); for (const r of host.querySelectorAll('.mcf-list [data-b]')) r.classList.toggle('sel', r.dataset.b === bid); drawStatusOnly(); }
  function drawStatusOnly() { const s = host.querySelector('.mcf-status'); const b = sel && S().branches.get(sel); s.textContent = s.textContent.replace(/ · picked: .*$/, '') + (b ? ' · picked: ' + M().titleOf(b.note) : ''); }
  function go(bid, remember = true) { const f = folder(); if (remember && f) history.push(f.bid); sel = null; M().openBranch(bid); }
  function openItem(bid) { const b = S().branches.get(bid); if (!b) return; if (isFolder(b.note)) go(bid); else { M().openBranch(bid); M().view('page'); } }
  function up() { const f = folder(); const b = f && S().branches.get(f.bid); if (!b || b.parent === 'root') return; const pb = S().placesOf(b.parent)[0]; if (pb) { go(pb.id); sel = f.bid; } }
  function onClick(e) {
    const pok = e.target.closest('[data-pok],[data-pno]'); if (pok && window.MCSort) { const b = S().branches.get(pok.dataset.pok || pok.dataset.pno); if (b) { if (pok.dataset.pok) MCSort.commit(b.note, b.parent); else { MCSort.reject(b.note, b.parent); M().toast('Not here: it will remember.'); } M().drawTree(); draw(); } return; }
    const tw = e.target.closest('[data-tw]'); if (tw) { const k = tw.dataset.tw; opened.has(k) ? opened.delete(k) : opened.add(k); saveOpen(); drawTreePane(); return; }
    const p = e.target.closest('[data-path]'); if (p) { const n = host.querySelector('.mcf-path')._path[+p.dataset.path]; const pb = S().placesOf(n.id)[0]; if (pb) go(pb.id); return; }
    const s = e.target.closest('[data-sort]'); if (s) { if (sortBy === s.dataset.sort) dir = -dir; else { sortBy = s.dataset.sort; dir = 1; } localStorage.setItem('mindcraft-folders-sort', sortBy); localStorage.setItem('mindcraft-folders-dir', dir); drawList(); return; }
    const m = e.target.closest('[data-m]'); if (m) { mode = m.dataset.m; localStorage.setItem('mindcraft-folders-mode', mode); drawList(); return; }
    const f = e.target.closest('[data-f]'); if (f) {
      const k = f.dataset.f; const fo = folder();
      if (k === 'back') { const b = history.pop(); if (b && S().branches.get(b)) go(b, false); }
      if (k === 'up') up();
      if ((k === 'newf' || k === 'newn') && fo) M().ask(k === 'newf' ? 'A new folder' : 'A new note', '', (t) => { if (t == null) return; const n = S().newNote({ title: t.trim() || (k === 'newf' ? 'New folder' : 'Untitled') }); if (k === 'newf') n.tags.push({ name: 'mcIcon', value: '📁' }); S().saveNote(n); const nb = S().place(n.id, fo.id); M().drawTree(); draw(); pick(nb.id); });
      return;
    }
    const node = e.target.closest('.mcf-node'); if (node) { go(node.dataset.b); return; }
    const r = e.target.closest('.mcf-list [data-b]'); if (r) { pick(r.dataset.b); host.querySelector('.mcf-list').focus({ preventScroll: true }); }
  }
  function onDbl(e) { const r = e.target.closest('.mcf-list [data-b]'); if (r) openItem(r.dataset.b); }
  function onMenu(e) { const r = e.target.closest('[data-b]'); if (!r || !M().rowMenu) return; e.preventDefault(); pick(r.dataset.b); M().rowMenu(r.dataset.b, e.clientX, e.clientY); }
  function onKey(e) {
    if (e.target.closest('input')) return;
    const rows = [...host.querySelectorAll('.mcf-list [data-b]')]; const i = rows.findIndex((r) => r.dataset.b === sel);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' && mode === 'icons') { const r = rows[Math.min(rows.length - 1, i + 1)]; if (r) { pick(r.dataset.b); r.scrollIntoView({ block: 'nearest' }); } }
    else if (e.key === 'ArrowUp' && e.altKey || e.key === 'Backspace') up();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' && mode === 'icons') { const r = rows[Math.max(0, i - 1)]; if (r) { pick(r.dataset.b); r.scrollIntoView({ block: 'nearest' }); } }
    else if (e.key === 'ArrowLeft' && e.altKey) { const b = history.pop(); if (b) go(b, false); }
    else if (e.key === 'Enter' && sel) openItem(sel);
    else if (e.key === ' ' && sel) { const b = S().branches.get(sel); if (b && window.MCPeek) MCPeek.show(b.note); }
    else if (e.key === 'F2' && sel) { const b = S().branches.get(sel); if (b) M().rename(b.note); }
    else if (e.key === 'Delete' && sel) { const b = S().branches.get(sel); if (b) { M().trash(b.note); sel = null; draw(); } }
    else return;
    e.preventDefault();
  }
  window.MCFolders = { mount, draw, isMounted: () => !!host };
})();
