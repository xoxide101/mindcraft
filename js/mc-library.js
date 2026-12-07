/* MCLibrary: the forest as a library.
     a tree or bush    a bookcase (a bush, from an outside source, is a donated collection: lighter wood)
     a note with notes inside   a binder: a thick spine with a label window and rings
     a note on its own          a book: a spine, thicker the longer it is
   The bookcase fills shelf by shelf. Click a binder or a book and it opens in the reader below: a binder lies open with
   a coloured tab for each section down its edge, the section you pick beside it (sections with sections of their own
   show their tabs in turn); a book opens as a page. ‹ › flip sections, Esc or × closes, 📄 opens it to write in.
   Shelves: the cases side by side.  Walk in: a round reading room, the cases around you (drag, ‹ ›, arrow keys).
     double-click = open as a page   right-click = the note menu */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const O = Object.assign({ room: false, sort: 'tree' }, JSON.parse(localStorage.getItem('mindcraft-library') || '{}'));
  const save = () => localStorage.setItem('mindcraft-library', JSON.stringify(O));
  let host = null, find = '', angle = 0, spin = null;
  let reader = null;   // { bid: the binder or book opened, at: the section shown (branch id), trail: [branch ids down into it] }
  const note = (id) => S().notes.get(id);
  const kids = (id) => S().kidsOf(id).filter((b) => { const n = note(b.note); return n && !n.trashed; });
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const len = (n) => (n.html || '').replace(/<[^>]+>/g, '').length;
  function sorted(list) {
    const k = { title: (b) => (note(b.note).title || '').toLowerCase(), length: (b) => -len(note(b.note)), changed: (b) => -(Date.parse(note(b.note).modified || 0) || 0) }[O.sort];
    return k ? [...list].sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0)) : list;
  }
  function colourOf(n, hue) {
    const own = window.MCStyle ? MCStyle.own(n.id) : {}; if (own.fill) return own.fill; if (own.branch) return own.branch;
    const h = hash(n.id); return `hsl(${(hue + (h % 50) - 25 + 360) % 360},${35 + (h >> 8) % 30}%,${30 + (h >> 16) % 22}%)`;
  }
  const hit = (n) => find && (n.title || '').toLowerCase().includes(find);
  const deepHit = (id, g = 0) => g < 6 && kids(id).some((k) => hit(note(k.note)) || deepHit(k.note, g + 1));
  function spine(b, hue) {
    const n = note(b.note); const inside = kids(n.id).length; const col = colourOf(n, hue); const h = hash(n.id);
    const lit = find ? (hit(n) || deepHit(n.id) ? ' hit' : ' dim') : '';
    const on = reader && reader.bid === b.id ? ' open' : '';
    const marks = (n.tags || []).filter((t) => t.name === 'mcMarker').map((t) => t.value).join('');
    if (inside) {   // a binder
      const w = Math.round(34 + Math.min(30, inside * 1.2));
      return `<div class="slot"><div class="mcl-binder${lit}${on}" data-b="${b.id}" tabindex="-1" style="width:${w}px;--c:${col}" title="${esc(n.title || 'Untitled')}: a binder, ${inside} section${inside === 1 ? '' : 's'} — click to open it"><i class="ring r1"></i><i class="ring r2"></i><span class="label"><span class="t">${esc(n.title || 'Untitled')}</span></span><b class="n">${inside}</b>${marks ? `<i class="mk">${esc(marks)}</i>` : ''}</div></div>`;
    }
    const L = len(n); const w = Math.round(16 + Math.min(30, Math.sqrt(L) / 4)), ht = 108 + (h % 30);
    return `<div class="slot"><div class="mcl-book${lit}${on}" data-b="${b.id}" tabindex="-1" style="width:${w}px;height:${ht}px;--c:${col}" title="${esc(n.title || 'Untitled')}${L ? ` · ${L.toLocaleString()} characters` : ' · empty'} — click to open it"><span class="t">${esc(n.title || 'Untitled')}</span>${marks ? `<i class="mk">${esc(marks)}</i>` : ''}<i class="band"></i></div></div>`;
  }
  function bookcase(tb, i) {
    const t = note(tb.note); const hue = (i * 137.5 + 20) % 360; const bush = M().isBush(t.id); const items = sorted(kids(t.id));
    const max = 200; let count = 0; const walk = (id, g = 0) => { for (const b of kids(id)) { count++; if (g < 30) walk(b.note, g + 1); } }; walk(t.id);
    return `<section class="mcl-case${bush ? ' bush' : ''}" data-case="${i}" data-top="${t.id}"><header data-face="${i}" title="${esc(t.title)}: ${count} notes"><span class="ic">${M().iconOf(t.id)}</span>${esc(t.title || 'Untitled')}<small>${bush ? 'collection · ' : ''}${items.filter((b) => kids(b.note).length).length} binders · ${items.filter((b) => !kids(b.note).length).length} books</small></header>
      <div class="shelves">${items.slice(0, max).map((b) => spine(b, hue)).join('')}${items.length > max ? `<span class="more">+${items.length - max} more</span>` : ''}${!items.length ? '<p class="bare">An empty bookcase.</p>' : ''}</div></section>`;
  }
  function mount(el) {
    host = el;
    el.innerHTML = `<div class="mcl-bar"><span class="mcl-modes" role="group" aria-label="Show as"><button data-mode="flat" title="The bookcases side by side">📚 Shelves</button><button data-mode="room" title="Walk in: a round reading room with the bookcases around you">🏛 Walk in</button></span>
      <span class="mcl-turn"><button data-turn="-1" title="Turn left (←)">‹</button><button data-turn="1" title="Turn right (→)">›</button></span>
      <label title="How the binders and books stand">Order <select data-sort><option value="tree">as in the tree</option><option value="title">A to Z</option><option value="length">longest first</option><option value="changed">newest first</option></select></label>
      <input type="search" class="mcl-find" placeholder="Find a book…" title="Light up the binders and books whose title matches (inside binders too)">
      <span class="mcl-count"></span></div>
      <div class="mcl-hall" tabindex="0"><div class="mcl-room"></div></div>
      <div class="mcl-reader" hidden></div>`;
    el.querySelector('[data-sort]').value = O.sort;
    el.querySelector('[data-sort]').addEventListener('change', (e) => { O.sort = e.target.value; save(); draw(); });
    el.querySelector('.mcl-find').addEventListener('input', (e) => { find = e.target.value.trim().toLowerCase(); draw(); });
    el.addEventListener('click', onClick); el.addEventListener('dblclick', onDbl);
    el.addEventListener('contextmenu', (e) => { const r = e.target.closest('.mcl-hall [data-b], .mcl-reader [data-sec]'); if (!r || !M().rowMenu) return; e.preventDefault(); M().rowMenu(r.dataset.b || r.dataset.sec, e.clientX, e.clientY); });
    document.addEventListener('keydown', (e) => {
      if (!el.isConnected || !el.offsetParent || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest && e.target.closest('input,select,textarea,[contenteditable="true"],.mc-peek,dialog')) return;
      if (reader && e.key === 'Escape') { if (host.classList.contains('zoomed')) zoom(false); else closeReader(); e.preventDefault(); return; }
      if (reader && (e.key === 'z' || e.key === 'Z')) { zoom(); e.preventDefault(); return; }
      if (reader && (e.key === 'PageDown' || (e.key === 'ArrowRight' && !O.room))) { flip(1); e.preventDefault(); return; }
      if (reader && (e.key === 'PageUp' || (e.key === 'ArrowLeft' && !O.room))) { flip(-1); e.preventDefault(); return; }
      if (O.room && e.key === 'ArrowLeft') { turn(-1); e.preventDefault(); } else if (O.room && e.key === 'ArrowRight') { turn(1); e.preventDefault(); }
    });
    const hall = el.querySelector('.mcl-hall');
    hall.addEventListener('pointerdown', (e) => { if (!O.room || e.target.closest('[data-b],header')) return; spin = { x: e.clientX, a: angle }; hall.setPointerCapture(e.pointerId); hall.classList.add('turning'); });
    hall.addEventListener('pointermove', (e) => { if (!spin) return; angle = spin.a - (e.clientX - spin.x) * 0.18; place(); });
    const end = () => { if (!spin) return; spin = null; hall.classList.remove('turning'); };
    hall.addEventListener('pointerup', end); hall.addEventListener('pointercancel', end); hall.addEventListener('lostpointercapture', end);
    hall.addEventListener('wheel', (e) => { if (!O.room) return; e.preventDefault(); angle += (e.deltaY + e.deltaX) * 0.05; place(); }, { passive: false });
  }
  const cases = () => M().tops().map((id) => S().placesOf(id).find((b) => b.parent === 'root')).filter(Boolean);
  function draw() {
    if (!host) return;
    const cs = cases(); const room = host.querySelector('.mcl-room');
    room.innerHTML = cs.map((b, i) => bookcase(b, i)).join('') || '<p class="bare">No trees yet.</p>';
    host.classList.toggle('walk', !!O.room);
    for (const b of host.querySelectorAll('[data-mode]')) b.classList.toggle('on', (b.dataset.mode === 'room') === !!O.room);
    host.querySelector('.mcl-count').textContent = `${cs.length} bookcase${cs.length === 1 ? '' : 's'} · ${room.querySelectorAll('.mcl-binder').length} binders · ${room.querySelectorAll('.mcl-book').length} books${find ? ` · ${room.querySelectorAll('.hit').length} found` : ''}`;
    place(); drawReader();
  }
  function place() {
    const room = host.querySelector('.mcl-room'); const list = [...room.querySelectorAll('.mcl-case')];
    if (!O.room) { room.style.transform = ''; for (const c of list) { c.style.transform = ''; c.classList.remove('back', 'facing'); } return; }
    const n = Math.max(list.length, 6), step = 360 / n, R = Math.max(620, n * 560 / (2 * Math.PI));
    room.style.transform = `translateZ(${R * 0.62}px) rotateY(${angle}deg)`;
    list.forEach((c, i) => { c.style.transform = `rotateY(${-i * step}deg) translateZ(${-R}px)`; const d = ((i * step - angle) % 360 + 540) % 360 - 180; c.classList.toggle('back', Math.abs(d) > 100); c.classList.toggle('facing', Math.abs(d) < step / 2); });
  }
  function turn(dir) { const n = Math.max(host.querySelectorAll('.mcl-case').length, 6); const step = 360 / n; angle = Math.round(angle / step) * step + dir * step; place(); }
  function faceCase(i) { const n = Math.max(host.querySelectorAll('.mcl-case').length, 6); angle = i * (360 / n); place(); }

  // ---------------------------------------------------------------- the reader: the binder or book, open
  function openReader(bid) {
    const b = S().branches.get(bid); if (!b) return;
    reader = { bid, at: bid, trail: [bid] };
    M()._pick = { id: b.note, bid }; dispatchEvent(new CustomEvent('mindcraft-pick'));
    for (const x of host.querySelectorAll('.mcl-hall .open')) x.classList.remove('open');
    for (const x of host.querySelectorAll(`.mcl-hall [data-b="${bid}"]`)) x.classList.add('open');
    drawReader(true);
  }
  function closeReader() { reader = null; host.classList.remove('zoomed'); for (const x of host.querySelectorAll('.mcl-hall .open')) x.classList.remove('open'); drawReader(); host.querySelector('.mcl-hall').focus({ preventScroll: true }); }
  // the sections beside the one shown: flip through them with ‹ ›
  function siblings() { const t = reader.trail; if (t.length < 2) return kids(S().branches.get(reader.bid).note); return kids(S().branches.get(t[t.length - 2]).note); }
  function flip(d) {
    if (!reader) return; const t = reader.trail;
    if (t.length < 2) { const first = kids(S().branches.get(reader.bid).note)[0]; if (first && d > 0) { t.push(first.id); reader.at = first.id; drawReader(); } return; }
    const sib = siblings(); const i = sib.findIndex((b) => b.id === reader.at); const nx = sib[i + d];
    if (nx) { t[t.length - 1] = nx.id; reader.at = nx.id; } else if (d < 0) { t.pop(); reader.at = t[t.length - 1]; }
    drawReader();
  }
  function drawReader(anim) {
    const r = host.querySelector('.mcl-reader');
    host.classList.toggle('reading', !!reader);
    if (!reader || !S().branches.get(reader.at)) { reader = null; r.hidden = true; host.classList.remove('reading'); return; }
    const top = S().branches.get(reader.bid), tn = note(top.note), at = S().branches.get(reader.at), an = note(at.note);
    const binder = kids(tn.id).length > 0; const hue = hash(tn.id) % 360;
    const crumbs = reader.trail.map((bid, i) => `<a data-trail="${i}" title="Back to ${esc(M().titleOf(S().branches.get(bid).note))}">${esc(M().titleOf(S().branches.get(bid).note))}</a>`).join('<span>›</span>');
    // the tabs down the edge: the sections of what is open at this level
    const levelOf = reader.trail.length < 2 ? top : S().branches.get(reader.trail[reader.trail.length - 2]);
    const tabs = binder ? kids(levelOf.note) : [];
    const subs = kids(an.id);
    const body = (an.html || '').trim() || '<p class="empty">An empty page.</p>';
    const depth = reader.trail.length - 1, lvl = !binder ? '📖 Book' : depth === 0 ? '🗂 Binder' : subs.length ? (depth === 1 ? '📑 Section' : '📑 Section in a section') : '📄 Page';
    const zoomed = host.classList.contains('zoomed');
    // where it grows: the same note in the forest, from the trunk out to this leaf
    const path = S().pathOf(at); const th = caseHue(path[0] && path[0].id);
    const grows = `<div class="grows" style="--g:${th}" title="The same note in the forest: from its tree out to this leaf"><span class="g-ico">🌳</span>${path.map((p, i) => `<span class="g-node${i === path.length - 1 ? ' leaf' : ''}">${esc(p.title || 'Untitled')}</span>`).join('<i class="g-twig"></i>')}<button data-r="tree" title="Show it in the Tree view, lit up where it grows">See it in the tree</button></div>`;
    const rel = related(an.id);
    const touches = rel.length ? `<div class="touches"><h4>Touches ${rel.length} other note${rel.length === 1 ? '' : 's'} <small>(the lines you see in the forest and graph)</small></h4>${rel.map((x) => { const p = S().placesOf(x.to)[0]; const tp = p ? S().pathOf(p)[0] : null; return `<a class="tch" data-go="${x.to}" style="--g:${caseHue(tp && tp.id)}" title="${esc(x.how)} · in ${esc(tp ? tp.title : '?')}: open it in its own binder"><b>${esc(M().titleOf(x.to))}</b><small>${esc(tp && tp.id !== x.to ? tp.title : '')}</small></a>`; }).join('')}</div>` : '';
    const elsewhere = S().placesOf(an.id).filter((p) => p.id !== at.id);
    const also = elsewhere.length ? `<div class="touches"><h4>Also filed in ${elsewhere.length} other place${elsewhere.length === 1 ? '' : 's'} <small>(where trees touch)</small></h4>${elsewhere.slice(0, 20).map((p) => { const pp = S().pathOf(p); return `<a class="tch" data-gob="${p.id}" style="--g:${caseHue(pp[0] && pp[0].id)}" title="Open it there"><b>${esc(pp.slice(-2, -1)[0]?.title || '')}</b><small>${esc(pp[0]?.title || '')}</small></a>`; }).join('')}</div>` : '';
    // the specific bits on this page to zoom to: its headings, or what a code sheet defines
    const tmp = document.createElement('div'); tmp.innerHTML = body; const nav = bitsNav(tmp);
    r.innerHTML = `<div class="rbar"><span class="kind" title="How deep you are: binder › section › page › the detail">${lvl}</span><nav class="crumbs">${crumbs}</nav>
        <button data-r="zoom" class="${zoomed ? 'on' : ''}" title="${zoomed ? 'Zoom out: the shelves again (Esc or Z)' : 'Zoom in: the page fills the screen (Z)'}">${zoomed ? '🔍 Zoom out' : '🔍 Zoom in'}</button>
        <button data-r="prev" title="The section before (PageUp)">‹</button><button data-r="next" title="The next section (PageDown)">›</button>
        <button data-r="peek" title="Read it in a small window">👁 Peek</button><button data-r="open" title="Open it as a page to write in">📄 Open</button><button data-r="close" title="Close the binder (Esc)">×</button></div>
      <div class="rbody${binder ? ' binder' : ' book'}" style="--h:${hue}">
        ${binder ? `<div class="rings"><i></i><i></i><i></i></div>` : ''}
        <article class="sheet">${grows}<h2>${esc(M().iconOf(an.id))} ${esc(an.title || 'Untitled')}</h2>
          ${reader.at === reader.bid && binder ? `<div class="toc"><h4>In this binder</h4><ol>${kids(an.id).map((k) => `<li><a data-sec="${k.id}">${esc(M().titleOf(k.note))}</a>${kids(k.note).length ? ` <small>${kids(k.note).length} inside</small>` : ''}</li>`).join('')}</ol></div>` : ''}
          ${nav}
          ${subs.length && reader.at !== reader.bid ? `<div class="pages"><h4>${subs.length} page${subs.length === 1 ? '' : 's'} in “${esc(an.title)}”</h4><div class="cards">${subs.slice(0, 120).map((k) => { const kn = note(k.note) || {}; const tx = (kn.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110); const n2 = kids(k.note).length; return `<a class="pcard" data-sec="${k.id}" title="Open “${esc(M().titleOf(k.note))}”"><b>${esc(M().iconOf(k.note))} ${esc(M().titleOf(k.note))}</b><span>${esc(tx) || '<i>empty</i>'}</span>${n2 ? `<small>${n2} inside</small>` : ''}</a>`; }).join('')}</div></div>` : ''}
          <div class="content">${body}</div>
          ${also}${touches}
        </article>
        ${binder ? `<div class="tabs">${tabs.slice(0, 60).map((k, i) => `<button data-sec="${k.id}" class="${reader.trail.includes(k.id) ? 'on' : ''}" style="--t:${(hue + i * 37) % 360}" title="${esc(M().titleOf(k.note))}">${esc(M().titleOf(k.note))}</button>`).join('')}${tabs.length > 60 ? `<span class="more">+${tabs.length - 60}</span>` : ''}</div>` : ''}
      </div>`;
    r.hidden = false; if (anim) { r.classList.remove('opening'); void r.offsetWidth; r.classList.add('opening'); }
    const sh = r.querySelector('.sheet'); if (sh) sh.scrollTop = 0;
    const lv = r.querySelector('.content .mc-live'); if (lv) liveFill(lv, at, r);
  }
  // the specific bits on a page to zoom to: its headings, or what a code sheet defines
  function bitsNav(el) {
    const bits = [...el.querySelectorAll('h2,h3,h4')].map((h, i) => ({ k: 'h', i, t: h.textContent.trim() })).filter((x) => x.t && !/^(Plan|Text.*|What it defines.*|Styles it names.*|Headings)$/.test(x.t))
      .concat(el.querySelector('pre') ? [...el.querySelectorAll('p code')].map((c) => ({ k: 'c', t: c.textContent.trim() })) : []).slice(0, 80);
    return bits.length > 1 ? `<nav class="onpage"><b title="Click one to zoom straight to it">On this page</b>${bits.map((x) => `<a data-bit="${x.k}" data-i="${x.k === 'h' ? x.i : esc(x.t)}">${x.k === 'c' ? `<code>${esc(x.t)}</code>` : esc(x.t)}</a>`).join('')}</nav>` : '';
  }
  // a mapped site's script or style is read from its real file when it is opened, never an old copy. The site's address is
  // on the nearest note above with a siteRoot, so a map can be moved under anything and still find its files.
  function siteRootOf(b) { const path = S().pathOf(b); for (let i = path.length - 1; i >= 0; i--) { const t = (path[i].tags || []).find((x) => x.name === 'siteRoot'); if (t) return t.value; } return null; }
  const liveCache = new Map();
  async function liveFill(el, at, r) {
    const f = el.dataset.file, root = siteRootOf(at);
    if (!root) { el.innerHTML = '<p class="dim">❓ Where this site lives isn’t known: no note above it has its address (siteRoot).</p>'; return; }
    const url = root + f.split('/').map(encodeURIComponent).join('/');
    let txt = liveCache.get(url);
    if (txt == null) { el.innerHTML = `<p class="dim">Reading ${esc(f)} from the server…</p>`; try { const res = await fetch(url, { credentials: 'same-origin' }); txt = res.ok ? await res.text() : null; } catch (e) { txt = null; } if (txt != null) liveCache.set(url, txt); }
    if (!el.isConnected) return;
    if (txt == null) { el.innerHTML = `<p class="dim">❓ ${esc(f)} couldn’t be read from the server: moved, renamed or gone?</p>`; return; }
    el.innerHTML = window.MCSite && MCSite.codeView ? MCSite.codeView(f, txt) : `<pre><code>${esc(txt.slice(0, 30000))}</code></pre>`;
    const art = r.querySelector('.sheet'); if (!art) return; const old = art.querySelector('nav.onpage'); const nv = bitsNav(art.querySelector('.content'));
    if (nv) { const t = document.createElement('div'); t.innerHTML = nv; if (old) old.replaceWith(t.firstElementChild); else art.querySelector('.content').before(t.firstElementChild); }
  }
  // ---------------------------------------------------------------- the forest and the books are the same notes: go back and forth
  // a bookcase's colour, the same one its shelf uses, so a note from another tree shows where it lives
  const caseHue = (topId) => { const i = (M().tops ? M().tops() : []).indexOf(topId); return i < 0 ? 30 : (i * 137.5 + 20) % 360; };
  // open the reader at any note: its binder is the branch just under the bookcase, the trail is the way down to it
  function openAt(bid) {
    let b = S().branches.get(bid); if (!b) return false;
    const chain = [b]; let g = 0;
    while (b.parent !== 'root' && g++ < 60) { const up = S().placesOf(b.parent)[0]; if (!up) break; chain.unshift(up); b = up; }
    if (chain.length < 2) { M().toast && M().toast('That is a whole bookcase: pick a binder on it.'); return false; }
    const trail = chain.slice(1).map((x) => x.id);
    openReader(trail[0]); reader.trail = trail; reader.at = trail[trail.length - 1]; drawReader();
    const sp = host.querySelector(`.mcl-hall [data-b="${trail[0]}"]`); if (sp) sp.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return true;
  }
  // what this note touches: connections both ways, links in its words, and the other places it also sits
  function related(id) {
    const out = new Map(); const add = (to, how) => { if (to === id || !note(to) || note(to).trashed) return; if (!out.has(to)) out.set(to, new Set()); out.get(to).add(how); };
    const n = note(id);
    for (const r of n.relations || []) if (r.name === 'link') add(r.to, r.value || 'connected');
    for (const to of M().linksOf ? M().linksOf(id) : []) add(to, 'named in it');
    for (const m of S().notes.values()) if (!m.trashed && (m.relations || []).some((r) => r.name === 'link' && r.to === id)) add(m.id, 'points here');
    return [...out].slice(0, 40).map(([to, how]) => ({ to, how: [...how].join(', ') }));
  }
  function zoom(on) { if (!reader) return; host.classList.toggle('zoomed', on); drawReader(); }
  // zoom to one detail: a heading, or where a code sheet defines a name (that line lights up)
  function toBit(k, i) {
    const sh = host.querySelector('.mcl-reader .sheet'); if (!sh) return; let el = null;
    if (k === 'h') el = sh.querySelectorAll('.content h2, .content h3, .content h4')[+i];
    else {
      const pre = sh.querySelector('.content pre'); if (!pre) return;
      if (!pre.dataset.lines) { const lines = pre.textContent.split('\n'); pre.innerHTML = lines.map((l) => `<span class="ln">${esc(l)}\n</span>`).join(''); pre.dataset.lines = '1'; }
      const nm = i.replace(/^window\./, ''), q = nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(i.startsWith('window.') ? 'window\\.' + q + '\\s*='
        : /^[.#]/.test(nm) ? '(^|[\\s,}])' + q + '([\\s,:{.]|$)'
        : '(function\\s+' + q + '\\b|\\b' + q + '\\s*=)');
      el = [...pre.querySelectorAll('.ln')].find((x) => re.test(x.textContent));
    }
    for (const x of sh.querySelectorAll('.hit')) x.classList.remove('hit');
    if (!el) return M().toast && M().toast('Not found in the part of the file that was kept.');
    el.classList.add('hit'); el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function goSection(bid) {   // a tab or a contents line: into it (as a deeper level when it is below what is shown)
    const t = reader.trail; const b = S().branches.get(bid); if (!b) return;
    const at = S().branches.get(reader.at);
    if (b.parent === at.note) t.push(bid);                         // a section of the one shown: one level deeper
    else { while (t.length > 1 && S().branches.get(t[t.length - 1]).parent !== b.parent) t.pop(); if (t.length > 1) t[t.length - 1] = bid; else t.push(bid); }
    reader.at = bid; drawReader();
  }
  function onClick(e) {
    const m = e.target.closest('[data-mode]'); if (m) { O.room = m.dataset.mode === 'room'; save(); draw(); host.querySelector('.mcl-hall').focus({ preventScroll: true }); return; }
    const tn = e.target.closest('[data-turn]'); if (tn) { if (!O.room) { O.room = true; save(); draw(); } turn(+tn.dataset.turn); return; }
    const nl = e.target.closest('.mcl-reader a[href^="#n="]'); if (nl) { e.preventDefault(); if (window.MCPeek) MCPeek.show(nl.getAttribute('href').slice(3)); return; }
    const rb = e.target.closest('[data-r]'); if (rb) { const k = rb.dataset.r; const at = reader && S().branches.get(reader.at);
      if (k === 'close') closeReader(); if (k === 'zoom') zoom();
      if (k === 'tree' && at) { M().openBranch(at.id); M().view('tree'); setTimeout(() => { const g = M().grove && M().grove(); if (g && g.reveal) g.reveal(at.id); }, 120); } if (k === 'prev') flip(-1); if (k === 'next') flip(1);
      if (k === 'peek' && at && window.MCPeek) MCPeek.show(at.note); if (k === 'open' && at) { M().openBranch(at.id); M().view('page'); } return; }
    const tr = e.target.closest('[data-trail]'); if (tr) { reader.trail = reader.trail.slice(0, +tr.dataset.trail + 1); reader.at = reader.trail[reader.trail.length - 1]; drawReader(); return; }
    const go = e.target.closest('[data-go],[data-gob]'); if (go) { const bid = go.dataset.gob || (S().placesOf(go.dataset.go)[0] || {}).id; if (bid) openAt(bid); return; }
    const bit = e.target.closest('[data-bit]'); if (bit) { toBit(bit.dataset.bit, bit.dataset.i); return; }
    const cd = e.target.closest('.mcl-reader .content p code'); if (cd && host.querySelector('.mcl-reader .content pre')) { toBit('c', cd.textContent.trim()); return; }
    const sec = e.target.closest('[data-sec]'); if (sec) { goSection(sec.dataset.sec); return; }
    const f = e.target.closest('header[data-face]'); if (f && O.room) { faceCase(+f.dataset.face); return; }
    const it = e.target.closest('.mcl-hall [data-b]'); if (it) { if (reader && reader.bid === it.dataset.b) closeReader(); else openReader(it.dataset.b); }
  }
  function onDbl(e) { const r = e.target.closest('.mcl-hall [data-b]'); if (!r) return; M().openBranch(r.dataset.b); M().view('page'); }
  window.MCLibrary = { mount, draw, isMounted: () => !!host, turn: (d) => turn(d), open: openReader, openAt, close: closeReader, state: () => ({ room: !!O.room, angle, reader: reader && { ...reader } }) };
})();
