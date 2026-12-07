/* MCPeek: see any note from anywhere, in a window over what you are doing (not a page change, unlike Trilium).
   Click a link, a card, a search hit, a backlink or a note in the forest: it opens here. Windows can be moved by their
   title bar, resized from the corner, kept side by side, and edited in place. Links inside a peek open another peek.
     MCPeek.show(noteId)   open (or bring forward) a window for that note */
(function () {
  'use strict';
  const M = () => window.MindCraft;
  const wins = new Map(); let z = 50, cascade = 0;

  function show(id) {
    const S = M().store, n = S.notes.get(id); if (!n) return;
    if (wins.has(id)) { const w = wins.get(id); w.style.zIndex = ++z; w.classList.add('flash'); setTimeout(() => w.classList.remove('flash'), 400); return w; }
    const w = document.createElement('section'); w.className = 'mc-peek'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Peek: ' + (n.title || 'Untitled'));
    const off = (cascade++ % 6) * 28;
    w.style.left = Math.max(10, Math.min(innerWidth - 470, innerWidth - 500 - off)) + 'px'; w.style.top = 110 + off + 'px'; w.style.zIndex = ++z;
    w.innerHTML = `<header><span class="ic"></span><b class="t"></b><button data-a="open" title="Open it as a full page (this window closes)">⤢ Page</button><button data-a="pin" title="Keep this window when others close">📌</button><button data-a="x" title="Close (Esc)">✕</button></header>
      <nav class="crumbs"></nav><div class="chips"></div><div class="body" contenteditable="true" spellcheck="true"></div><footer></footer><i class="grip" title="Drag to resize"></i>`;
    document.body.append(w); wins.set(id, w); fill(w, id);
    // move by the title bar
    const head = w.querySelector('header');
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return; w.style.zIndex = ++z; const sx = e.clientX - w.offsetLeft, sy = e.clientY - w.offsetTop; head.setPointerCapture(e.pointerId);
      const mv = (ev) => { w.style.left = Math.max(-w.offsetWidth + 80, Math.min(innerWidth - 80, ev.clientX - sx)) + 'px'; w.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - sy)) + 'px'; };
      const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); };
      head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
    });
    // resize from the corner
    const grip = w.querySelector('.grip');
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); const sw = w.offsetWidth, sh = w.offsetHeight, sx = e.clientX, sy = e.clientY;
      const mv = (ev) => { w.style.width = Math.max(300, sw + ev.clientX - sx) + 'px'; w.style.height = Math.max(200, sh + ev.clientY - sy) + 'px'; };
      const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
    });
    w.addEventListener('pointerdown', () => { w.style.zIndex = ++z; }, true);
    w.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]');
      if (a) { if (a.dataset.a === 'x') close(id); if (a.dataset.a === 'pin') w.classList.toggle('pinned'); if (a.dataset.a === 'open') { save(w, id); close(id); M().open(id); } return; }
      const l = e.target.closest('a[href^="#n="], [data-peek]');
      if (l) { e.preventDefault(); const to = l.dataset.peek || l.getAttribute('href').slice(3); if (e.ctrlKey || e.metaKey) M().open(to); else show(to); }
    });
    const body = w.querySelector('.body'); let t = 0;
    body.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => save(w, id), 700); });
    body.addEventListener('blur', () => save(w, id));
    return w;
  }
  function fill(w, id) {
    const m = M(), S = m.store, n = S.notes.get(id), esc = m.esc;
    w.querySelector('.ic').textContent = m.iconOf(id); w.querySelector('.t').textContent = n.title || 'Untitled'; w.querySelector('.t').title = n.title || '';
    const places = S.placesOf(id);
    w.querySelector('.crumbs').innerHTML = places.map((b) => S.pathOf(b).slice(0, -1).map((p) => `<a data-peek="${p.id}" title="Peek at ${esc(p.title)}">${esc(p.title)}</a>`).join(' › ')).join('<span class="or"> · also in </span>') || '<i>Not in any tree (Trash?)</i>';
    w.querySelector('.chips').innerHTML = (n.tags || []).filter((t) => !['tree', 'bush'].includes(t.name) && !(window.MCStyle && MCStyle.isStyleTag(t.name))).map((t) => `<span class="mc-chip">#${esc(t.name)}${t.value ? '=' + esc(t.value) : ''}</span>`).join('');
    w.querySelector('.body').innerHTML = n.html || '<p></p>';
    const kids = S.kidsOf(id), back = [...S.notes.values()].filter((x) => !x.trashed && x.id !== id && ((x.html || '').includes(`#n=${id}"`) || (x.relations || []).some((r) => r.to === id && r.name === 'link')));
    const out = (n.relations || []).filter((r) => r.name === 'link' && S.notes.get(r.to));
    const textLinks = [...new Set([...(n.html || '').matchAll(/#n=([\w-]+)"/g)].map((x) => x[1]))].filter((x) => S.notes.get(x) && x !== id);
    const list = (label, items) => items.length ? `<div><h4>${label}</h4>${items.join('')}</div>` : '';
    w.querySelector('footer').innerHTML =
      list('Inside', kids.map((b) => `<a data-peek="${b.note}">${esc(m.iconOf(b.note))} ${esc(m.titleOf(b.note))}</a>`)) +
      list('Links to', textLinks.map((x) => `<a data-peek="${x}">🔗 ${esc(m.titleOf(x))}</a>`)) +
      list('Connected to', out.map((r) => `<a data-peek="${r.to}">→ ${esc(m.titleOf(r.to))}${r.value ? ` <small>(${esc(r.value)})</small>` : ''}</a>`)) +
      list('Links here', back.map((x) => `<a data-peek="${x.id}">↩ ${esc(x.title || 'Untitled')}</a>`)) || '<div class="none">Nothing inside, nothing linked yet.</div>';
  }
  function save(w, id) {
    const m = M(), S = m.store, n = S.notes.get(id); if (!n) return; const html = w.querySelector('.body').innerHTML;
    if (html === n.html) return; S.addRevision(n); n.html = html; S.saveNote(n);
    const c = m.cur(); if (c.note === id && c.view === 'page' && m.editor()) m.editor().setHtml(html);
  }
  function close(id) { const w = wins.get(id); if (!w) return; save(w, id); w.remove(); wins.delete(id); }
  function closeAll(keepPinned = true) { for (const [id, w] of [...wins]) if (!(keepPinned && w.classList.contains('pinned'))) close(id); }
  addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !wins.size) return; const top = [...wins].sort((a, b) => b[1].style.zIndex - a[1].style.zIndex)[0]; if (top && top[1].contains(document.activeElement) || !document.activeElement || document.activeElement === document.body) close(top[0]); });
  // keep open windows in step when a note changes elsewhere
  window.addEventListener('mindcraft-ready', () => M().store.on((what, data) => { if (what === 'note' && wins.has(data) && !wins.get(data).contains(document.activeElement)) fill(wins.get(data), data); }));
  window.MCPeek = { show, close, closeAll, open: () => [...wins.keys()] };
})();
