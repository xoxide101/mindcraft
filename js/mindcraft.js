/* MindCraft 0.1: your mind as a tree of knowledge.
   Each thinker is a tree (you, Claude, a group, a class…): its notes are the thoughts, its branches how they connect.
   Trees stand side by side in one forest, and where a note lives in two trees their branches touch: that is the
   common space. The same notes are shown as an outline (for working), a page, cards, the grown tree, or the forest.
   Built on Trilium's ideas (tree, clones, labels, links, journal) with a calmer face; Trilium exports go both ways. */
(function () {
  'use strict';
  const S = window.MCStore;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
  const UI_KEY = 'mindcraft-ui';
  const ui = Object.assign({ open: null, expanded: [], view: 'page' }, JSON.parse(localStorage.getItem(UI_KEY) || '{}'));
  const expanded = new Set(ui.expanded);
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ open: cur.branch, expanded: [...expanded], view }));
  let cur = { note: null, branch: null }, view = ui.view || 'page', editor = null, dirty = false, saveTimer = 0;

  // ------------------------------------------------------------------ helpers
  function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), ms); }
  const note = (id) => S.notes.get(id);
  const titleOf = (id) => (note(id) && note(id).title) || 'Untitled';
  const tag = (n, name) => (n.tags || []).find((t) => t.name === name);
  const isTree = (n) => !!(n && tag(n, 'tree'));
  const isBush = (n) => !!(n && tag(n, 'bush'));          // a source brought in (Trilium…): kept in its own shape
  const standsAtTop = (n) => isTree(n) || isBush(n);
  function treeOfBranch(b) { const p = S.pathOf(b); return p[0] || null; }
  function treesOfNote(id) { const out = new Map(); for (const b of S.placesOf(id)) { const t = treeOfBranch(b); if (t) out.set(t.id, t); } return [...out.values()]; }
  const ICON = { person: '🌳', ai: '🌲', sprout: '🌱', colony: '🌴', group: '🌴', class: '🌴' };   // a tree = one individual; a colony grows from roots shared with them
  // tags people see: the look of a note (mcShape, colour…) and the forest's own marks stay out of the chips
  const shownTags = (n) => (n.tags || []).filter((t) => !['tree', 'bush'].includes(t.name) && !(window.MCStyle && MCStyle.isStyleTag(t.name)) && !(window.MCJob && MCJob.isJobTag(t.name)));
  function iconOf(n, b) {
    const own = tag(n, 'mcIcon'); if (own && own.value) return own.value;
    if (isTree(n)) return ICON[tag(n, 'tree').value] || '🌳';
    if (isBush(n)) return '🪴';
    if (tag(n, 'dateNote')) return '📅'; if (tag(n, 'calendarRoot') || tag(n, 'yearNote') || tag(n, 'monthNote')) return '🗓';
    if (n.type === 'code') return '⌨'; if (n.type === 'file') return '📎'; if (n.type === 'image') return '🖼';
    if (n.type && !['text', 'book'].includes(n.type)) return '◈';
    return S.kidsOf(n.id).length ? '🌿' : '🍃';
  }

  // ------------------------------------------------------------------ the forest: trees at the top
  // Whoever opens MindCraft plants a tree in their own name (the Craft account name when logged in), once.
  // Which tree is "mine" is remembered per browser, so two people on two browsers each grow their own.
  const ME_KEY = 'mindcraft-me';
  function accountName() { const u = window.CraftAccount && CraftAccount.user && CraftAccount.user(); return u ? (u.display || u.name || u.user || '') : ''; }
  function plantPerson(name) {
    const me = S.newNote({ title: name, tags: [{ name: 'tree', value: 'person' }], html: `<p>${esc(name)}’s tree: the thoughts I have, and what my mind connects them to.</p>` });
    S.place(me.id, 'root', 10); localStorage.setItem(ME_KEY, me.id); return me;
  }
  function ensureForest() {
    const tops = S.kidsOf('root');
    let me = myTree();
    if (!me) {
      const name = accountName();
      // an account tree with my name is already in the forest (planted on another browser): that one is mine
      const same = name && tops.map((b) => note(b.note)).find((n) => isTree(n) && tag(n, 'tree').value === 'person' && n.title === name);
      if (same) { localStorage.setItem(ME_KEY, same.id); me = same; }
      else if (!tops.some((b) => isTree(note(b.note)) && tag(note(b.note), 'tree').value === 'person')) me = plantPerson(name || 'Me');
    }
    // notes that were at the top before trees existed move into my tree
    if (me) { let moved = 0; for (const b of tops) if (!standsAtTop(note(b.note))) { b.parent = me.id; moved++; } if (moved) S.saveTree(); }
    seedClaude();
  }
  function myTree() {
    const id = localStorage.getItem(ME_KEY); if (id && note(id) && isTree(note(id)) && !note(id).trashed) return note(id);
    const b = S.kidsOf('root').find((x) => { const n = note(x.note); return isTree(n) && tag(n, 'tree').value === 'person'; });
    return b ? note(b.note) : null;
  }
  // When someone logs in on a browser where the forest has no tree in their name yet, a tree is planted for them.
  addEventListener('craft-account', () => setTimeout(() => {
    const name = accountName(); if (!name) return;
    const has = S.kidsOf('root').map((b) => note(b.note)).find((n) => isTree(n) && n.title === name);
    if (has) { localStorage.setItem(ME_KEY, has.id); return; }
    const mine = myTree(); if (mine && mine.title === 'Me') { mine.title = name; S.saveNote(mine); }   // the unnamed tree becomes theirs
    else plantPerson(name);
    drawTree(); toast(`${name}’s tree is in the forest.`);
  }, 400));

  // Claude's own tree ("and you do the same"): what I hold about our work, planted once. The MindCraft note sits in
  // both trees, so the two trees touch from the start.
  function seedClaude() {
    if (S.kidsOf('root').some((b) => { const n = note(b.note); return isTree(n) && tag(n, 'tree').value === 'ai' && n.title === 'Claude'; })) return;
    if (localStorage.getItem('mindcraft-claude-seeded')) return;
    const me = myTree(); localStorage.setItem('mindcraft-claude-seeded', '1');
    const c = S.newNote({ title: 'Claude', tags: [{ name: 'tree', value: 'ai' }], html: '<p>Claude’s tree: what I hold about the work we do together, and how my thinking connects it. Where a note is in both our trees, our branches touch.</p>' });
    S.place(c.id, 'root', 20);
    const grow = (parent, title, html, kids) => { const n = S.newNote({ title, html: html ? `<p>${html}</p>` : '' }); S.place(n.id, parent); for (const k of kids || []) grow(n.id, ...k); return n; };
    grow(c.id, 'How I think about our work', 'One core, many uses: a board of shapes, a tree of notes, a 3D map are the same thoughts seen differently.', [
      ['Tools equal for people and AI', 'Everything has a button for you and a command for me.'],
      ['Guest first, login optional', 'Works in the browser alone; the account keeps it everywhere.'],
      ['Automate the common case, hand tools for the odd one', ''],
    ]);
    grow(c.id, 'The Craft family', 'The apps we build, one family sharing its parts.', [
      ['Boards: WBCraft and FlowCraft', 'Shapes and links: the board every idea app stands on.'],
      ['Words: LibraryCraft, WriteCraft', ''],
      ['Pictures and 3D: ImageCraft, 3DCraft, FormaCraft', ''],
      ['Food, money, mail, contacts', 'FoodCraft, MoneyCraft, EmailCraft, ContactsCraft.'],
    ]);
    grow(c.id, 'Open questions', 'Things I want to understand better.', [
      ['How should many people’s trees meet?', 'One forest on the server, every tree its own owner, touching where notes are shared.'],
      ['When does a bush become part of a tree?', 'Graft piece by piece, or all at once?'],
    ]);
    // the meeting place: MindCraft itself, in both trees
    const shared = S.newNote({ title: 'MindCraft — where our trees touch', tags: [{ name: 'shared' }], html: '<p>A meeting isn’t a place people go; it is where thought connects. This note lives in both trees.</p>' });
    S.place(shared.id, c.id, 5); if (me) S.place(shared.id, me.id, 5);
  }
  // A tree is one individual (a person, an AI). Everything else is branches. A group, class or team is a COLONIAL
  // tree: it doesn't stand on its own roots but grows up from roots shared with the individual trees it comes from
  // (like an aspen grove: many trunks, one root system). Its roots are relations named 'root' to those trees.
  function addTree(kind) {
    if (kind === 'colony') return addColony();
    ask(kind === 'ai' ? 'Name of the AI (one individual)' : 'Whose tree is it? (one person)', '', (name) => {
      if (!name) return;
      const n = S.newNote({ title: name, tags: [{ name: 'tree', value: kind }], html: `<p>${esc(name)}’s tree.</p>` });
      const b = S.place(n.id, 'root'); openBranch(b.id); toast(`${name}’s tree is planted in the forest.`);
    });
  }
  const individuals = () => S.kidsOf('root').map((b) => note(b.note)).filter((n) => isTree(n) && ['person', 'ai'].includes(tag(n, 'tree').value));
  function addColony() {
    const list = individuals();
    dialog('A colonial tree: shared roots', `<p>A colony grows from the roots of the trees it shares. Name it and tick whose roots it grows from.</p><input type="text" id="colName" placeholder="Name (a team, a class, a family…)">` +
      list.map((n) => `<label class="row" style="cursor:pointer"><input type="checkbox" value="${n.id}"> ${ICON[tag(n, 'tree').value]} ${esc(n.title)}</label>`).join(''),
      [['Cancel'], ['Plant it', () => {
        const name = $('#colName').value.trim(); const ids = [...document.querySelectorAll('#dialog input[type=checkbox]:checked')].map((c) => c.value);
        if (!name || ids.length < 1) { toast('Give it a name and at least one tree to grow from.'); return false; }
        const n = S.newNote({ title: name, tags: [{ name: 'tree', value: 'colony' }], relations: ids.map((to) => ({ name: 'root', to })), html: `<p>${esc(name)}: a colony, growing from the roots of ${ids.map((i) => esc(titleOf(i))).join(', ')}.</p>` });
        const b = S.place(n.id, 'root'); openBranch(b.id); toast(`${name} grows from ${ids.length} shared root${ids.length > 1 ? 's' : ''}.`);
      }, 'mc-primary']], (body) => $('#colName', body).focus());
  }
  // ROOT SHOOTS: one individual tree sends up another tree from its own roots, for a subject or a different use
  // ("Me › Cooking", "Me › Work"). It is still that individual: a 'sprout' tree with one 'root' relation to it.
  const rootsOf = (n) => (n.relations || []).filter((r) => r.name === 'root').map((r) => r.to).filter((id) => note(id));
  const shootsOf = (id) => S.kidsOf('root').map((b) => note(b.note)).filter((n) => n && isTree(n) && rootsOf(n).includes(id));
  function sproutFrom(treeId) {
    ask(`A new tree from ${titleOf(treeId)}’s roots: what is it for? (a subject or a use)`, '', (name) => {
      if (!name) return;
      const n = S.newNote({ title: name, tags: [{ name: 'tree', value: 'sprout' }], relations: [{ name: 'root', to: treeId }], html: `<p>${esc(name)}: grown from ${esc(titleOf(treeId))}’s roots.</p>` });
      const b = S.place(n.id, 'root'); openBranch(b.id); toast(`${name} grows from ${titleOf(treeId)}’s roots.`);
    });
  }
  // a branch that has grown big enough becomes its own tree, still rooted in the tree it came from
  function branchToTree(bid) {
    const b = S.branches.get(bid), n = note(b.note), from = treeOfBranch(b); if (!from) return;
    b.parent = 'root'; b.pos = 99999;
    n.tags = (n.tags || []).filter((t) => t.name !== 'tree').concat([{ name: 'tree', value: 'sprout' }]);
    n.relations = (n.relations || []).filter((r) => r.name !== 'root').concat([{ name: 'root', to: from.id }]);
    S.saveNote(n); S.saveTree(); openBranch(bid); toast(`“${n.title}” is now its own tree, growing from ${from.title}’s roots.`);
  }
  // top of the forest in a sensible order: each individual, then the trees grown from its roots, then colonies, then bushes
  function topOrder() {
    const tops = S.kidsOf('root'); const used = new Set(); const out = [];
    const add = (b) => { if (b && !used.has(b.id)) { used.add(b.id); out.push(b); } };
    const byNote = new Map(tops.map((b) => [b.note, b]));
    const walk = (b, depth) => { add(b); b._shoot = depth; for (const s of shootsOf(b.note)) if (rootsOf(s).length === 1) walk(byNote.get(s.id), depth + 1); };
    for (const b of tops) { const n = note(b.note); if (isTree(n) && ['person', 'ai'].includes(tag(n, 'tree').value)) walk(b, 0); }
    for (const b of tops) if (isTree(note(b.note)) && !isBush(note(b.note))) { if (!used.has(b.id)) b._shoot = 0; add(b); }
    for (const b of tops) { if (!used.has(b.id)) b._shoot = 0; add(b); }
    return out;
  }
  const PLANT = () => [['🌳 A tree for a person', () => addTree('person')], ['🌲 A tree for an AI', () => addTree('ai')], null, ['🌴 A colony (shared roots)…', () => addTree('colony'), 'A group, class or team: not a tree of its own but one growing from roots shared with the individual trees']];

  // ------------------------------------------------------------------ the outline (left)
  function rowMarks(n) {
    const t = n.tags || []; const pr = t.find((x) => x.name === 'mcPriority'), pg = t.find((x) => x.name === 'mcProgress'); const sy = t.filter((x) => x.name === 'mcMarker').map((x) => x.value);
    if (!pr && !pg && !sy.length) return '';
    return `<span class="mk">${pr && window.MCStyle ? `<i class="pr" style="background:${MCStyle.PRIORITY[+pr.value - 1]}" title="Priority ${esc(pr.value)}">${esc(pr.value)}</i>` : ''}${pg ? `<i class="pg" title="${esc(pg.value)}% done">${esc(pg.value)}%</i>` : ''}${esc(sy.join(''))}</span>`;
  }
  function drawTree() {
    const host = $('#tree'); host.innerHTML = '';
    const make = (parentId, into, depth) => {
      for (const b of (parentId === 'root' ? topOrder() : S.kidsOf(parentId))) {
        const n = note(b.note); if (!n) continue;
        const kids = S.kidsOf(n.id); const open = expanded.has(b.id);
        const row = document.createElement('div'); row.className = 'mc-row' + (b.id === cur.branch ? ' on' : '') + (b.pencil ? ' pencil' : ''); row.dataset.b = b.id; row.draggable = true; row.setAttribute('role', 'treeitem');
        const places = S.placesOf(n.id).length;
        const trees = places > 1 ? treesOfNote(n.id) : [];
        row.innerHTML = `<span class="tw" title="${kids.length ? (open ? 'Fold' : 'Unfold') : ''}">${kids.length ? (open ? '▾' : '▸') : ''}</span><span class="ic">${iconOf(n, b)}</span><span class="tt"${tag(n, 'color') && tag(n, 'color').value ? ` style="color:${esc(tag(n, 'color').value)}"` : ''}>${b.prefix ? `<span class="pre">${esc(b.prefix)}</span>` : ''}${esc(n.title || 'Untitled')}</span>${rowMarks(n)}${places > 1 ? `<span class="cl" title="This note lives in ${places} places${trees.length > 1 ? ', in ' + trees.length + ' trees (where they touch)' : ''}: ${esc(S.placesOf(n.id).map((x) => S.pathOf(x).map((p) => p.title).join(' › ')).join(' · '))}">${trees.length > 1 ? '⇄' : '⧉'} ${places}</span>` : ''}`;
        row.style.paddingLeft = 6 + 'px';
        if (parentId === 'root' && b._shoot) { row.style.paddingLeft = 6 + b._shoot * 16 + 'px'; row.insertAdjacentHTML('afterbegin', `<span class="root-mark" title="Grows from ${esc(rootsOf(n).map(titleOf).join(', '))}’s roots">⤷</span>`); }
        else if (parentId === 'root' && rootsOf(n).length > 1) row.title = `A colony: grows from the roots of ${rootsOf(n).map(titleOf).join(', ')}`;
        into.append(row);
        if (kids.length && open) { const box = document.createElement('div'); box.className = 'mc-kids'; into.append(box); make(n.id, box, depth + 1); }
      }
    };
    make('root', host, 0);
    const add = document.createElement('div'); add.innerHTML = `<button class="mc-link-btn" id="plantBtn" title="Plant a tree for one person or one AI, or a colony that grows from roots they share">＋ Plant a tree</button>`; host.append(add);
    $('#trashCount').textContent = [...S.notes.values()].filter((n) => n.trashed).length || '';
  }

  $('#tree').addEventListener('click', (e) => {
    if (e.target.id === 'plantBtn') { menuAt(e.target, PLANT()); return; }
    const row = e.target.closest('.mc-row'); if (!row) return;
    if (e.target.classList.contains('tw')) { toggle(row.dataset.b); return; }
    openBranch(row.dataset.b); if (innerWidth < 760) document.body.classList.remove('side-open');
  });
  $('#tree').addEventListener('dblclick', (e) => { const row = e.target.closest('.mc-row'); if (row) toggle(row.dataset.b); });
  $('#tree').addEventListener('contextmenu', (e) => { const row = e.target.closest('.mc-row'); if (!row) return; e.preventDefault(); rowMenu(row.dataset.b, e.clientX, e.clientY); });
  function toggle(bid) { expanded.has(bid) ? expanded.delete(bid) : expanded.add(bid); saveUi(); drawTree(); }

  // drag a row onto another: top quarter = before it, bottom quarter = after it, middle = inside it
  let dragB = null;
  $('#tree').addEventListener('dragstart', (e) => { const row = e.target.closest('.mc-row'); if (!row) return; dragB = row.dataset.b; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragB); });
  $('#tree').addEventListener('dragover', (e) => {
    const row = e.target.closest('.mc-row'); clearDrop(); if (!row || !dragB || row.dataset.b === dragB) return;
    e.preventDefault(); const r = row.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
    row.classList.add(y < 0.25 ? 'drop-before' : y > 0.75 ? 'drop-after' : 'drop-in');
  });
  $('#tree').addEventListener('dragleave', clearDrop);
  $('#tree').addEventListener('drop', (e) => {
    const row = e.target.closest('.mc-row'); const how = row && ['drop-before', 'drop-after', 'drop-in'].find((c) => row.classList.contains(c)); clearDrop();
    if (!row || !how || !dragB) return; e.preventDefault();
    const moving = S.branches.get(dragB), target = S.branches.get(row.dataset.b);
    const newParent = how === 'drop-in' ? target.note : target.parent;
    if (S.isInside(newParent, moving.note) || newParent === moving.note) { toast('A note can’t go inside itself.'); return; }
    if (newParent === 'root' && !standsAtTop(note(moving.note))) { toast('Only trees and bushes stand at the top of the forest: drop it inside one.'); return; }
    moving.parent = newParent;
    if (how === 'drop-in') { const k = S.kidsOf(newParent).filter((x) => x.id !== moving.id); moving.pos = (k.length ? k[k.length - 1].pos : 0) + 10; expanded.add(target.id); }
    else { const sibs = S.kidsOf(newParent).filter((x) => x.id !== moving.id); const i = sibs.findIndex((x) => x.id === target.id); sibs.splice(how === 'drop-before' ? i : i + 1, 0, moving); sibs.forEach((x, j) => (x.pos = (j + 1) * 10)); }
    S.saveTree(); saveUi(); drawTree(); if (cur.note) drawMeta();
  });
  function clearDrop() { for (const r of document.querySelectorAll('.drop-in,.drop-before,.drop-after')) r.classList.remove('drop-in', 'drop-before', 'drop-after'); }

  function rowMenu(bid, x, y) {
    const b = S.branches.get(bid), n = note(b.note); const places = S.placesOf(n.id).length;
    menuAtXY(x, y, [
      ['📄 Open', () => openBranch(bid)],
      window.MCLibrary && b.parent !== 'root' ? ['📚 On the shelf', () => { window.MindCraft.view('library'); setTimeout(() => MCLibrary.openAt(bid), 60); }, 'The same note in the Library: its binder taken off the shelf, opened at this page'] : null,
      ['＋ New note inside', () => newNoteIn(n.id)],
      ['＋ New note below', () => { if (b.parent === 'root') return newNoteIn(n.id); const sibs = S.kidsOf(b.parent); const i = sibs.findIndex((s) => s.id === bid); const nn = S.newNote({ title: '' }); const nb = S.place(nn.id, b.parent, b.pos + 1); sibs.slice(i + 1).forEach((s) => (s.pos += 2)); S.saveTree(); openBranch(nb.id, { focusTitle: true }); }],
      null,
      ['✏️ Rename', () => ask('Rename', n.title, (t) => { if (t != null) { n.title = t; S.saveNote(n); refresh(); } })],
      inBush(b) && !isBush(n) ? ['🌱 Graft into my tree…', () => graft(n), 'Put this note (and what is inside it) into your own tree. It stays in the bush too, so the bush keeps its shape and your tree touches it there.'] : null,
      isBush(n) ? ['🌱 Graft all of it into my tree…', () => graft(n, true), 'Every top note of this bush goes into a spot in your tree; the bush keeps its shape'] : null,
      ['⇄ Also put in…', () => pickNote('Also put this note in… (it stays here too)', (to) => { if (S.isInside(to, n.id)) return toast('Not inside itself.'); S.place(n.id, to); toast(`Now also in “${titleOf(to)}”.`); refresh(); }), 'Place the same note in another spot or another tree: one note, several places (edit it once, it changes everywhere)'],
      ['↪ Move to…', () => pickNote('Move this note to…', (to) => { if (S.isInside(to, n.id) || to === n.id) return toast('Not inside itself.'); b.parent = to; b.pos = 99999; S.saveTree(); refresh(); })],
      window.MCSort && b.parent !== 'root' ? ['📥 Send to Unsorted', () => { MCSort.addToTray(n.id); refresh(); toast(`“${n.title || 'Untitled'}” is in Unsorted too: the Sort view will suggest where it goes.`); }, 'Put it in the Unsorted tray (it stays here too) so the Sort view can suggest a better place'] : null,
      ['🔗 Copy a link to it', () => { navigator.clipboard?.writeText(`[[${n.title}]]`); toast('Copied: paste it in a note, or type [[ in a note to link.'); }],
      null,
      isTree(n) && ['person', 'ai', 'sprout'].includes(tag(n, 'tree').value) ? ['🌱 Grow a new tree from its roots…', () => sproutFrom(n.id), 'A tree for a subject or a different use, growing from this one’s roots'] : null,
      b.parent !== 'root' && !inBush(b) ? ['🌱 Make it its own tree (same roots)', () => branchToTree(bid), 'This branch becomes a tree of its own, still growing from the roots of the tree it is in'] : null,
      places > 1 ? ['✂ Take it out of here (keep the other places)', () => { S.branches.delete(bid); S.saveTree(); refresh(); toast(`Taken out of here; it is still in ${places - 1} other place${places > 2 ? 's' : ''}.`); }] : null,
      ['🗑 To trash', () => trashNote(n.id), 'Throw it away (and what is only inside it). You can bring it back from Trash.', 'danger'],
    ].filter((x) => x !== undefined));
  }

  function inBush(b) { const top = S.pathOf(b)[0]; return !!(top && isBush(top)); }
  // Grafting: the same note goes into my tree as well (a clone in Trilium's words). Nothing is copied, so the source
  // keeps its form and both stay one thought: edit it in either place and it changes in both.
  function graft(n, all) {
    const me = myTree(); if (!me) return toast('Plant your tree first.');
    pickNote(all ? `Graft “${n.title}” into… (pick a spot in your tree)` : `Graft “${n.title}” into… (pick a spot in your tree)`, (to) => {
      const top = S.pathOf(S.placesOf(to)[0] || {})[0];
      if (!top || top.id !== me.id) toast('That spot isn’t in your tree, but it is grafted there anyway.');
      const list = all ? S.kidsOf(n.id).map((b) => b.note) : [n.id]; let done = 0;
      for (const id of list) { if (S.isInside(to, id) || to === id) continue; if (S.kidsOf(to).some((b) => b.note === id)) continue; S.place(id, to); done++; }
      toast(`${done} grafted into “${titleOf(to)}”: still in the bush too.`); refresh();
    });
  }

  // ------------------------------------------------------------------ opening a note
  // Back / Forward, like a browser: every note you open and every view you switch to is a step
  const back = [], fwd = [];
  function remember() { if (!cur.branch) return; const top = back[back.length - 1]; if (top && top.b === cur.branch && top.v === view) return; back.push({ b: cur.branch, v: view }); if (back.length > 200) back.shift(); fwd.length = 0; drawNav(); }
  function goHist(from, to) { const st = from.pop(); if (!st) return toast(from === back ? 'Nothing further back.' : 'Nothing further forward.'); to.push({ b: cur.branch, v: view }); if (S.branches.get(st.b)) { flushEdit(); view = st.v; openBranch(st.b, { hist: true }); saveUi(); } drawNav(); }
  function drawNav() { $('#backBtn').disabled = !back.length; $('#fwdBtn').disabled = !fwd.length; }
  function openBranch(bid, o = {}) {
    const b = S.branches.get(bid); if (!b || !note(b.note)) return;
    if (!o.hist && bid !== cur.branch) remember();
    flushEdit();
    cur = { note: b.note, branch: bid };
    for (const p of S.pathOf(b).slice(0, -1)) { const pb = S.placesOf(p.id).find((x) => S.pathOf(x)[0] === S.pathOf(b)[0]) || S.placesOf(p.id)[0]; if (pb) expanded.add(pb.id); }
    saveUi(); $('#empty').hidden = true; $('#page').hidden = false;
    drawTree(); drawPage(); if (o.focusTitle) setTimeout(() => $('#title').focus(), 30);
    const row = document.querySelector(`.mc-row[data-b="${bid}"]`); row?.scrollIntoView({ block: 'nearest' });
  }
  function openNote(id) { const b = S.placesOf(id).sort((x, y) => (x.id === cur.branch) - (y.id === cur.branch))[0]; if (b) openBranch(b.id); else toast('That note isn’t in the tree any more (maybe in Trash).'); }

  function drawPage() {
    const n = note(cur.note); if (!n) return;
    $('#title').value = n.title || '';
    drawCrumbs(); drawMeta();
    for (const v of document.querySelectorAll('.mc-views button')) v.classList.toggle('on', v.dataset.view === view);
    setTimeout(drawStatus, 0);
    const wide = ['tree', 'forest', 'folders', 'sort', 'graph', 'g3d', 'library'].includes(view);
    document.body.classList.toggle('mc-wide', wide);
    $('#viewPage').hidden = view !== 'page'; $('#viewCards').hidden = view !== 'cards'; $('#viewMap').hidden = !(view === 'tree' || view === 'forest');
    $('#viewFolders').hidden = view !== 'folders'; $('#viewSort').hidden = view !== 'sort'; $('#viewGraph').hidden = !(view === 'graph' || view === 'g3d'); $('#viewLibrary').hidden = view !== 'library';
    if (window.MCGraph) MCGraph.pause(!(view === 'graph' || view === 'g3d'));
    drawJob(view === 'page' ? n : null);
    if (view === 'page') { if (!editor) makeEditor(); editor.setHtml(n.html || ''); dirty = false; drawBelow(); }
    else if (view === 'cards') drawCards();
    else if (view === 'sort') { if (!MCSort.isMounted()) MCSort.mount($('#viewSort')); MCSort.draw(); }
    else if (view === 'folders') { if (!MCFolders.isMounted()) MCFolders.mount($('#viewFolders')); MCFolders.draw(); }
    else if (view === 'graph' || view === 'g3d') { if (!MCGraph.isMounted()) MCGraph.mount($('#viewGraph')); MCGraph.show(view === 'g3d' ? '3d' : '2d'); }
    else if (view === 'library') { if (!MCLibrary.isMounted()) MCLibrary.mount($('#viewLibrary')); MCLibrary.draw(); }
    else drawGrown(view);
  }
  // a job card (Job Branch) sits above the page: the facts of an opportunity, the page below is your own notes on it
  function drawJob(n) {
    const jc = $('#jobCard'); if (!jc || !window.MCJob) return;
    if (!jc.dataset.m) { MCJob.mount(jc); jc.dataset.m = '1'; }
    if (n && MCJob.shows(n)) MCJob.draw(n, jc); else { jc.hidden = true; jc.innerHTML = ''; }
  }
  function drawCrumbs() {
    const b = S.branches.get(cur.branch); const path = S.pathOf(b);
    $('#crumbs').innerHTML = path.slice(0, -1).map((p) => `<a data-n="${p.id}" title="Open ${esc(p.title)}">${esc(p.title)}</a>`).join(' › ') + (path.length > 1 ? ' ›' : '');
  }
  $('#crumbs').addEventListener('click', (e) => { const a = e.target.closest('a[data-n]'); if (a) openNote(a.dataset.n); });
  function drawMeta() {
    const n = note(cur.note); if (!n) return;
    $('#tags').innerHTML = shownTags(n).map((t, i) => `<span class="mc-chip" title="Tag: ${esc(t.name)}${t.value ? ' = ' + esc(t.value) : ''}. Search #${esc(t.name)} to find every note with it.">#${esc(t.name)}${t.value ? '=' + esc(t.value) : ''}<button class="x" data-i="${i}" title="Remove this tag">×</button></span>`).join('');
    const places = S.placesOf(n.id).filter((b) => b.id !== cur.branch);
    const trees = treesOfNote(n.id);
    const rootLine = isTree(n) ? [rootsOf(n).length ? `⤷ Grows from the roots of ${rootsOf(n).map((id) => `<a data-n="${id}">${esc(titleOf(id))}</a>`).join(', ')}` : '', shootsOf(n.id).length ? `Its roots also grow: ${shootsOf(n.id).map((x) => `<a data-n="${x.id}">${ICON[tag(x, 'tree').value] || ''} ${esc(x.title)}</a>`).join(', ')}` : ''].filter(Boolean).join(' · ') : '';
    $('#alsoIn').innerHTML = (rootLine ? rootLine + (places.length ? ' · ' : '') : '') + (places.length ? `${trees.length > 1 ? '⇄ Where trees touch · ' : ''}Also in: ` + places.map((b) => `<a data-b="${b.id}" title="${esc(S.pathOf(b).map((p) => p.title).join(' › '))}">${esc((S.pathOf(b)[S.pathOf(b).length - 2] || {}).title || 'top')}</a>`).join(', ') : '');
  }
  $('#tags').addEventListener('click', (e) => { const x = e.target.closest('.x'); if (!x) return; const n = note(cur.note); const shown = shownTags(n); const t = shown[+x.dataset.i]; n.tags = n.tags.filter((y) => y !== t); S.saveNote(n); drawMeta(); });
  $('#alsoIn').addEventListener('click', (e) => { const a = e.target.closest('a[data-b],a[data-n]'); if (!a) return; if (a.dataset.b) openBranch(a.dataset.b); else openNote(a.dataset.n); });
  $('#addTag').addEventListener('click', () => ask('Add a tag (a word; name=value works too)', '', (t) => {
    t = (t || '').trim().replace(/^#/, ''); if (!t) return; const [name, ...v] = t.split('='); const n = note(cur.note);
    n.tags.push({ name: name.trim().replace(/\s+/g, '-'), value: v.join('=').trim() }); S.saveNote(n); drawMeta();
  }));
  $('#title').addEventListener('input', () => { const n = note(cur.note); n.title = $('#title').value; S.saveNote(n); clearTimeout(drawTree.t); drawTree.t = setTimeout(drawTree, 250); });
  $('#title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); editor?.focus(); } });
  for (const v of document.querySelectorAll('.mc-views button')) v.addEventListener('click', () => { flushEdit(); if (v.dataset.view !== view) remember(); view = v.dataset.view; saveUi(); drawPage(); });

  // ---------------------------------------------------------------- the status bar: the same things in the same place in every view
  // left: what you are looking at; right: the zoom of the view that has one (its own buttons, driven from here), then the views
  const VIEWNAME = { page: 'Page', cards: 'Cards', sort: 'Sort', folders: 'Folders', tree: 'Tree', forest: 'Forest', graph: 'Graph', g3d: '3D', library: 'Library' };
  let sbSrc = null, sbObs = null;
  function zoomSource() {
    const q = (root, s) => root && root.querySelector(s);
    if (view === 'tree' || view === 'forest') { const r = $('#viewMap'); return { in: q(r, '[data-z=in]'), out: q(r, '[data-z=out]'), fit: q(r, '[data-z=fit]'), range: q(r, 'input.zoom'), pct: q(r, '.mc-grove-tools .pct') }; }
    if (view === 'g3d') { const r = $('#viewGraph'); return { in: q(r, '[data-nav=in]'), out: q(r, '[data-nav=out]'), fit: q(r, '[data-a=fit]') }; }
    if (view === 'graph') { const r = $('#viewGraph'); return { fit: q(r, '[data-a=fit]') }; }
    return null;
  }
  function drawStatus() {
    const n = note(cur.note); const all = [...S.notes.values()].filter((x) => !x.trashed).length;
    const words = n ? ((n.html || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length) : 0;
    const inside = n ? S.kidsOf(n.id).length : 0;
    const what = view === 'page' ? `${words.toLocaleString()} word${words === 1 ? '' : 's'}${inside ? ` · ${inside} inside` : ''}`
      : view === 'forest' || view === 'g3d' || view === 'library' ? `${topOrder().length} trees and bushes · ${all.toLocaleString()} notes`
      : `${inside} inside · ${all.toLocaleString()} notes in all`;
    $('#sbWhere').textContent = `${VIEWNAME[view] || view} · ${n ? (n.title || 'Untitled') : ''} · ${what}`;
    // the zoom: the view's own controls, worked from here (they stay where the view wires them, just out of sight)
    const src = zoomSource(); const z = $('#sbZoom'); sbSrc = src; if (sbObs) { sbObs.disconnect(); sbObs = null; }
    z.hidden = !src;
    if (!src) return;
    for (const k of ['in', 'out', 'fit']) z.querySelector(`[data-sbz=${k}]`).hidden = !src[k];
    z.querySelector('input').hidden = !src.range; z.querySelector('.sb-pct').hidden = !src.pct;
    const mirror = () => { if (src.pct) z.querySelector('.sb-pct').textContent = src.pct.textContent; if (src.range) z.querySelector('input').value = src.range.value; };
    mirror(); if (src.pct) { sbObs = new MutationObserver(mirror); sbObs.observe(src.pct, { childList: true, characterData: true, subtree: true }); }
  }
  $('#sbZoom').addEventListener('click', (e) => { const b = e.target.closest('[data-sbz]'); if (!b || !sbSrc) return; const t = sbSrc[b.dataset.sbz]; if (t) t.click(); });
  $('#sbZoom input').addEventListener('input', (e) => { if (!sbSrc || !sbSrc.range) return; sbSrc.range.value = e.target.value; sbSrc.range.dispatchEvent(new Event('input', { bubbles: true })); });
  S.on && S.on(() => { clearTimeout(drawStatus.t); drawStatus.t = setTimeout(drawStatus, 400); });

  // ------------------------------------------------------------------ the page: Craft editor + [[links]]
  function makeEditor() {
    editor = CraftEditor.mount($('#editor'), { groups: ['style', 'font', 'paragraph', 'insert', 'history'], html: '', changed: onEdit, toast, ask: (title, text, o) => new Promise((res) => ask(title, (o && o.input && o.input.value) || '', res)) });
    editor.ed.addEventListener('input', linkTyping);
    editor.ed.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#n="]'); if (a) { e.preventDefault(); const id = a.getAttribute('href').slice(3); if (e.ctrlKey || e.metaKey) openNote(id); else (window.MCPeek ? MCPeek.show(id) : openNote(id)); } });
    editor.ed.addEventListener('blur', flushEdit);
  }
  function onEdit() { dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flushEdit, 900); }
  function flushEdit() {
    if (!dirty || !editor || !cur.note) return; dirty = false; clearTimeout(saveTimer);
    const n = note(cur.note); if (!n) return; const html = editor.html();
    if (html !== n.html) { S.addRevision(n); n.html = html; S.saveNote(n); drawBelow(); }
  }
  function linkTyping() {
    onEdit();
    const sel = getSelection(); if (!sel.rangeCount) return; const r = sel.getRangeAt(0); const node = r.startContainer;
    if (node.nodeType !== 3) return; const before = node.data.slice(0, r.startOffset); const m = /\[\[([^\]\n]{0,40})$/.exec(before);
    if (!m) { hidePicker(); return; }
    const rect = r.getBoundingClientRect();
    showPicker(rect.left, rect.bottom + 4, m[1], (id) => {
      const start = r.startOffset - m[0].length; const range = document.createRange(); range.setStart(node, start); range.setEnd(node, r.startOffset); range.deleteContents();
      const a = document.createElement('a'); a.href = '#n=' + id; a.className = 'mc-link'; a.textContent = titleOf(id); range.insertNode(a);
      const after = document.createTextNode(' '); a.after(after); sel.collapse(after, 1); onEdit();
    }, { create: true, inline: true });
  }
  function drawBelow() {
    const n = note(cur.note);
    const kids = S.kidsOf(n.id);
    $('#children').innerHTML = kids.length ? kids.map((b) => `<a class="it" data-b="${b.id}">${iconOf(note(b.note), b)} ${esc(titleOf(b.note))}</a>`).join('') : `<div class="none">Nothing inside yet. <a class="it" data-new="1" style="display:inline;padding:0;color:var(--accent)">＋ add a note inside</a></div>`;
    const back = [...S.notes.values()].filter((x) => !x.trashed && x.id !== n.id && ((x.html || '').includes(`#n=${n.id}"`) || (x.relations || []).some((r) => r.to === n.id)));
    $('#backlinks').innerHTML = back.length ? back.map((x) => `<a class="it" data-n="${x.id}">↩ ${esc(x.title || 'Untitled')}</a>`).join('') : '<div class="none">No other note links here yet. In any note, type [[ to link.</div>';
  }
  $('#children').addEventListener('click', (e) => { const a = e.target.closest('[data-b],[data-new]'); if (!a) return; if (a.dataset.new) newNoteIn(cur.note); else openBranch(a.dataset.b); });
  $('#backlinks').addEventListener('click', (e) => { const a = e.target.closest('[data-n]'); if (a) (window.MCPeek ? MCPeek.show(a.dataset.n) : openNote(a.dataset.n)); });

  // ------------------------------------------------------------------ cards
  function drawCards() {
    const kids = S.kidsOf(cur.note);
    $('#viewCards').innerHTML = kids.map((b) => { const n = note(b.note); return `<div class="mc-card" data-b="${b.id}" title="Open ${esc(n.title)}"><b>${iconOf(n, b)} ${esc(n.title || 'Untitled')}</b><p>${esc(textOf(n.html).slice(0, 260))}</p><small>${S.kidsOf(n.id).length ? S.kidsOf(n.id).length + ' inside · ' : ''}${new Date(n.modified).toLocaleDateString()}</small></div>`; }).join('') + `<div class="mc-card add" data-new="1" title="A new note inside this one">＋ New card</div>`;
  }
  $('#viewCards').addEventListener('click', (e) => { const c = e.target.closest('.mc-card'); if (!c) return; if (c.dataset.new) newNoteIn(cur.note); else { const b = S.branches.get(c.dataset.b); (window.MCPeek ? MCPeek.show(b.note) : openNote(b.note)); } });
  $('#viewCards').addEventListener('dblclick', (e) => { const c = e.target.closest('.mc-card[data-b]'); if (c) openBranch(c.dataset.b); });

  // ------------------------------------------------------------------ the grown tree and the forest (js/mc-grove.js)
  let grove = null;
  const linksIn = (n) => [...new Set([...(n.html || '').matchAll(/#n=([\w-]+)"/g)].map((m) => m[1]))].filter((id) => note(id) && !note(id).trashed);
  // connections made on purpose are relations named 'link' (Trilium keeps them as relations too); both ways = one on each side
  // where trees' roots meet: every pair of trees (and bushes) that share a note, are connected (→ ↔) or link in their words
  function treeLinks() {
    const tops = topOrder().map((b) => b.note); const isTop = new Set(tops); const where = new Map();
    for (const top of tops) { const seen = new Set(), stack = [top]; while (stack.length) { const id = stack.pop(); if (seen.has(id) || seen.size > 20000) continue; seen.add(id); const n = note(id); if (!n || n.trashed) continue; if (!where.has(id)) where.set(id, new Set()); where.get(id).add(top); for (const b of S.kidsOf(id)) stack.push(b.note); } }
    const pairs = new Map();
    const add = (a, b, kind, item) => { if (a === b) return; const [x, y] = a < b ? [a, b] : [b, a]; const k = x + '|' + y; if (!pairs.has(k)) pairs.set(k, { a: x, b: y, shared: [], links: [] }); const p = pairs.get(k); if (p[kind].length < 300 && !p[kind].some((i) => JSON.stringify(i) === JSON.stringify(item))) p[kind].push(item); };
    for (const [id, set] of where) if (set.size > 1 && !isTop.has(id)) { const arr = [...set]; for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) add(arr[i], arr[j], 'shared', id); }
    for (const [id, set] of where) {
      const n = note(id); const tos = [...(n.relations || []).filter((r) => r.name === 'link').map((r) => r.to), ...linksIn(n)];
      for (const to of tos) { const ts = where.get(to); if (!ts) continue; for (const A of set) for (const B of ts) if (A !== B && !(set.has(B) && ts.has(A))) add(A, B, 'links', [id, to]); }
    }
    return [...pairs.values()];
  }
  function relLinks() {
    const out = [], seen = new Set();
    for (const n of S.notes.values()) { if (n.trashed) continue; for (const r of n.relations || []) { if (r.name !== 'link' || !note(r.to) || note(r.to).trashed) continue;
      const back = (note(r.to).relations || []).some((x) => x.name === 'link' && x.to === n.id);
      const key = back ? [n.id, r.to].sort().join('|') : n.id + '>' + r.to; if (seen.has(key)) continue; seen.add(key);
      out.push({ from: n.id, to: r.to, both: back, label: r.value || '' }); } }
    return out;
  }
  function connect(a, b, both, label) {
    const add = (x, y) => { const n = note(x); n.relations = n.relations || []; if (!n.relations.some((r) => r.name === 'link' && r.to === y)) { n.relations.push({ name: 'link', to: y, value: label || '' }); S.saveNote(n); } };
    add(a, b); if (both) add(b, a);
    toast(`${titleOf(a)} ${both ? '↔' : '→'} ${titleOf(b)}: connected.`); if (cur.note) { drawMeta(); if (view === 'page') drawBelow(); }
  }
  function unlink(a, b) { for (const [x, y] of [[a, b], [b, a]]) { const n = note(x); if (!n) continue; const before = (n.relations || []).length; n.relations = (n.relations || []).filter((r) => !(r.name === 'link' && r.to === y)); if (n.relations.length !== before) S.saveNote(n); } }
  function groveCtx() {
    return {
      tops: (mode) => {
        if (mode === 'forest') return topOrder().map((b) => ({ bid: b.id, id: b.note }));
        const b = S.branches.get(cur.branch); const top = S.pathOf(b)[0] || note(cur.note); const tb = S.placesOf(top.id).find((x) => x.parent === 'root') || S.placesOf(top.id)[0];
        return tb ? [{ bid: tb.id, id: top.id }] : [];
      },
      kids: (id) => S.kidsOf(id).filter((b) => note(b.note) && !note(b.note).trashed).map((b) => ({ bid: b.id, id: b.note })),
      title: (id) => titleOf(id), icon: (id) => iconOf(note(id) || {}, null),
      kind: (id) => { const n = note(id); return isBush(n) ? 'bush' : isTree(n) ? tag(n, 'tree').value : ''; },
      current: () => cur.note, shared: (id) => treesOfNote(id).length > 1,
      rootsOf: (id) => rootsOf(note(id) || {}),
      links: (id) => linksIn(note(id) || {}),
      backlinks: (id) => [...S.notes.values()].filter((x) => !x.trashed && x.id !== id && (x.html || '').includes(`#n=${id}"`)).map((x) => x.id),
      relLinks, connect, unlink, treeLinks, peek: (id) => window.MCPeek && MCPeek.show(id),
      topOf: (bid) => { const b = S.branches.get(bid); if (!b) return null; const top = S.pathOf(b)[0]; if (!top) return null; const tb = S.placesOf(top.id).find((x) => x.parent === 'root') || S.placesOf(top.id)[0]; return tb ? { bid: tb.id, id: top.id } : null; },
      parentOf: (bid) => { const b = S.branches.get(bid); if (!b || b.parent === 'root') return null; const top = S.pathOf(b)[0]; const pb = S.placesOf(b.parent); const x = pb.find((y) => S.pathOf(y)[0] === top) || pb[0]; return x ? { bid: x.id, id: x.note } : null; },
      look: (id, parent, depth, idx, top) => window.MCStyle ? MCStyle.computed(id, parent, depth, idx, top) : null,
      theme: () => window.MCStyle ? MCStyle.themeId() : 'forest',
      picked: (p) => { window.MindCraft._pick = p; dispatchEvent(new CustomEvent('mindcraft-pick')); },
      snippet: (id) => textOf((note(id) || {}).html).slice(0, 180),
      where: (bid) => { const b = S.branches.get(bid); return b ? S.pathOf(b).slice(0, -1).map((p) => p.title).join(' › ') : ''; },
      find: (q) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return [...S.notes.values()].filter((n) => !n.trashed && n.id !== 'root' && w.every((x) => (n.title || '').toLowerCase().includes(x) || textOf(n.html).toLowerCase().includes(x) || (n.tags || []).some((t) => ('#' + t.name).includes(x)))).map((n) => n.id); },
      pathsTo: (id) => S.placesOf(id).map((b) => { const keys = []; let x = b; for (let i = 0; x && i < 60; i++) { keys.unshift(x.id); if (x.parent === 'root') break; const pb = S.placesOf(x.parent); x = pb.find((y) => S.pathOf(y)[0] === S.pathOf(b)[0]) || pb[0]; } return keys; }),
      canDrop: (bid, toId) => { const b = S.branches.get(bid); return b && toId !== b.note && !S.isInside(toId, b.note); },
      dropKind: (bid, toId, ctrl) => { const b = S.branches.get(bid); const fromBush = inBush(b); const toTop = S.pathOf(S.placesOf(toId)[0] || {})[0]; return ctrl || (fromBush && !(toTop && isBush(toTop))) ? 'also' : 'move'; },
      move: (bid, toId) => { const b = S.branches.get(bid); b.parent = toId; b.pos = 99999; S.saveTree(); drawTree(); toast(`Moved into “${titleOf(toId)}”.`); },
      alsoPut: (id, toId) => { if (S.kidsOf(toId).some((b) => b.note === id)) return toast('It is already there.'); S.place(id, toId); drawTree(); toast(`Now also in “${titleOf(toId)}”${inBush(S.placesOf(id)[0]) ? ' (grafted: still in the bush too)' : ''}.`); },
      open: (bid) => { view = 'page'; openBranch(bid); },
      actions: (bid, id) => [
        ['👁 Peek', () => window.MCPeek && MCPeek.show(id), 'See it in a window over the forest, without leaving it'],
        ['📄 Open', () => { view = 'page'; openBranch(bid); }, 'Open it as a page to read and write'],
        ['＋ Note inside', () => ask('A new note inside “' + titleOf(id) + '”', '', (t) => { if (!t) return; const nn = S.newNote({ title: t }); S.place(nn.id, id); drawTree(); grove.refresh(); })],
        ['🎨 Format', () => window.MCStyle && MCStyle.showPane(true), 'Shape, colours, text, icon, markers, branch: the Format pane'],
        ['✏️ Rename', () => ask('Rename', titleOf(id), (t) => { if (t == null) return; const n = note(id); n.title = t; S.saveNote(n); drawTree(); grove.refresh(); })],
      ],
    };
  }
  function drawGrown(kind) {
    if (!grove) { grove = MCGrove.mount($('#viewMap'), groveCtx()); if (window.MCStyle) MCStyle.stencil($('#viewMap')); }
    document.body.classList.add('mc-wide');
    setTimeout(() => grove.show(kind, kind === 'tree' ? (S.pathOf(S.branches.get(cur.branch))[0] || {}).id : null));
  }

  // ------------------------------------------------------------------ new notes, Today, trash
  function newNoteIn(parentId) {
    if (!parentId) parentId = (myTree() || {}).id;
    const n = S.newNote({ title: '' }); const b = S.place(n.id, parentId);
    const pb = S.placesOf(parentId)[0]; if (pb) expanded.add(pb.id);
    view = 'page'; openBranch(b.id, { focusTitle: true });
  }
  function childByTag(parent, name, value) { return S.kidsOf(parent).find((b) => { const t = tag(note(b.note), name); return t && (value == null || t.value === value); }); }
  function ensureChild(parent, title, tagName, value, pos) {
    let b = childByTag(parent, tagName, value); if (b) return b.note;
    const n = S.newNote({ title, tags: [{ name: tagName, value: value || '' }] }); S.place(n.id, parent, pos); return n.id;
  }
  function today() {
    const me = myTree(); if (!me) return;
    const d = new Date(), y = String(d.getFullYear()), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    const journal = ensureChild(me.id, 'Journal', 'calendarRoot', '', 5);
    const year = ensureChild(journal, y, 'yearNote', y);
    const month = ensureChild(year, `${m} - ${d.toLocaleDateString(undefined, { month: 'long' })}`, 'monthNote', `${y}-${m}`, +m * 10);
    let day = childByTag(month, 'dateNote', `${y}-${m}-${dd}`);
    if (!day) { const n = S.newNote({ title: `${dd} - ${d.toLocaleDateString(undefined, { weekday: 'long' })}`, tags: [{ name: 'dateNote', value: `${y}-${m}-${dd}` }], html: '<p></p>' }); day = S.place(n.id, month, +dd * 10); }
    view = 'page'; openBranch(day.id);
  }
  function trashNote(id) {
    const n = note(id); const only = (x) => S.placesOf(x).length <= 1;
    const gather = (x, acc) => { acc.push(x); for (const b of S.kidsOf(x)) if (only(b.note)) gather(b.note, acc); return acc; };
    const all = gather(id, []); const at = S.now();
    for (const x of all) { const nn = note(x); nn.trashed = at; S.saveNote(nn, { quiet: true }); }
    toast(`“${n.title || 'Untitled'}”${all.length > 1 ? ` and ${all.length - 1} inside` : ''} moved to Trash.`);
    if (all.includes(cur.note)) { const up = S.branches.get(cur.branch); cur = { note: null, branch: null }; const p = up && S.placesOf(up.parent)[0]; if (p) openBranch(p.id); else showStart(); }
    drawTree();
  }
  function showTrash() {
    const list = [...S.notes.values()].filter((n) => n.trashed).sort((a, b) => (b.trashed > a.trashed ? 1 : -1));
    dialog('Trash', list.length ? list.map((n) => `<div class="row"><div class="grow"><b>${esc(n.title || 'Untitled')}</b><small>Thrown away ${new Date(n.trashed).toLocaleString()}</small></div><button class="mc-btn" data-back="${n.id}" title="Put it back where it was">Bring back</button><button class="mc-btn mc-danger" data-kill="${n.id}" title="Delete for good: this can’t be undone">Delete</button></div>`).join('') : '<p>The trash is empty.</p>', [['Close']], (body) => {
      body.addEventListener('click', async (e) => {
        const back = e.target.dataset.back, kill = e.target.dataset.kill;
        if (back) { const n = note(back); delete n.trashed; S.saveNote(n, { quiet: true }); if (!S.placesOf(back).length) S.place(back, (myTree() || {}).id); e.target.closest('.row').remove(); drawTree(); toast('Brought back.'); }
        if (kill && confirm(`Delete “${titleOf(kill)}” for good? This can’t be undone.`)) { for (const [k, b] of [...S.branches]) if (b.note === kill) S.branches.delete(k); S.saveTree(); await S.dropNote(kill); e.target.closest('.row').remove(); drawTree(); }
      });
    });
  }

  // ------------------------------------------------------------------ history
  function showHistory() {
    flushEdit(); const n = note(cur.note); const list = (S.revs.get(n.id) || []).slice().reverse();
    dialog(`Earlier versions of “${esc(n.title || 'Untitled')}”`, list.length ? list.map((r, i) => `<div class="row"><div class="grow"><b>${new Date(r.at).toLocaleString()}</b><small>${esc(textOf(r.html).slice(0, 120))}</small></div><button class="mc-btn" data-see="${i}">Look</button><button class="mc-btn" data-use="${i}" title="Make this the note again (what is there now is kept as a version too)">Bring back</button></div>`).join('') + '<div class="preview" id="revPrev" hidden></div>' : '<p>No earlier versions yet: they are kept as you write (the last 30, in this browser).</p>', [['Close']], (body) => {
      body.addEventListener('click', (e) => {
        const see = e.target.dataset.see, use = e.target.dataset.use;
        if (see != null) { const p = $('#revPrev', body); p.hidden = false; p.innerHTML = list[+see].html; }
        if (use != null) { S.addRevision(n); n.html = list[+use].html; n.title = list[+use].title || n.title; S.saveNote(n); closeDialog(); drawPage(); drawTree(); toast('That version is back.'); }
      });
    });
  }

  // ------------------------------------------------------------------ search
  function search(q) {
    q = q.trim(); const res = $('#results'), tree = $('#tree');
    if (!q) { res.hidden = true; tree.hidden = false; return; }
    const words = q.toLowerCase().split(/\s+/).filter(Boolean); const tags = words.filter((w) => w.startsWith('#')).map((w) => w.slice(1)); const plain = words.filter((w) => !w.startsWith('#'));
    const hits = [];
    for (const n of S.notes.values()) {
      if (n.trashed || n.id === 'root') continue;
      if (tags.some((t) => !(n.tags || []).some((x) => x.name.toLowerCase().includes(t) || (x.value || '').toLowerCase().includes(t)))) continue;
      const title = (n.title || '').toLowerCase(), body = textOf(n.html).toLowerCase();
      if (!plain.every((w) => title.includes(w) || body.includes(w))) continue;
      const score = plain.reduce((s, w) => s + (title.includes(w) ? 5 : 0) + (body.split(w).length - 1), 0);
      const i = plain.length ? body.indexOf(plain[0]) : -1; const snip = i >= 0 ? textOf(n.html).slice(Math.max(0, i - 50), i + 110) : textOf(n.html).slice(0, 140);
      hits.push({ n, score, snip });
    }
    hits.sort((a, b) => b.score - a.score);
    const mark = (s) => { let h = esc(s); for (const w of plain) h = h.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`); return h; };
    res.innerHTML = hits.length ? hits.slice(0, 80).map(({ n, snip }) => { const b = S.placesOf(n.id)[0]; const path = b ? S.pathOf(b).slice(0, -1).map((p) => p.title).join(' › ') : ''; return `<div class="mc-hit" data-n="${n.id}"><b>${mark(n.title || 'Untitled')}</b><span class="path">${esc(path)}</span><small>${mark(snip)}</small></div>`; }).join('') : '<div class="none">Nothing found.</div>';
    res.hidden = false; tree.hidden = true;
  }
  $('#q').addEventListener('input', () => search($('#q').value));
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#q').value = ''; search(''); } if (e.key === 'Enter') { const h = $('#results .mc-hit'); if (h) openNote(h.dataset.n); } });
  $('#results').addEventListener('click', (e) => { const h = e.target.closest('.mc-hit'); if (!h) return; if (e.ctrlKey || e.metaKey) openNote(h.dataset.n); else (window.MCPeek ? MCPeek.show(h.dataset.n) : openNote(h.dataset.n)); });
  $('#results').addEventListener('dblclick', (e) => { const h = e.target.closest('.mc-hit'); if (h) openNote(h.dataset.n); });

  // ------------------------------------------------------------------ menus, pickers, dialogs
  function menuAtXY(x, y, items) {
    const m = $('#menu'); m.innerHTML = '';
    for (const it of items) {
      if (!it) { if (m.lastChild && m.lastChild.tagName !== 'HR') m.append(document.createElement('hr')); continue; }
      const [label, fn, tip, cls] = it; const b = document.createElement('button'); b.textContent = label; if (tip) b.title = tip; if (cls) b.className = cls;
      b.addEventListener('click', () => { hideMenu(); fn(); }); m.append(b);
    }
    m.hidden = false; const r = m.getBoundingClientRect();
    m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px'; m.querySelector('button')?.focus();
  }
  function menuAt(el, items) { const r = el.getBoundingClientRect(); menuAtXY(r.left, r.bottom + 4, items); }
  function hideMenu() { $('#menu').hidden = true; }
  addEventListener('mousedown', (e) => { if (!e.target.closest('#menu')) hideMenu(); if (!e.target.closest('#picker')) hidePicker(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hideMenu(); hidePicker(); if (!$('#dialog').hidden) closeDialog(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#q').focus(); }
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); newNoteIn(cur.note); }
  });

  let pickCb = null, pickOpts = {};
  function showPicker(x, y, query, cb, o = {}) {
    pickCb = cb; pickOpts = o; const p = $('#picker'); p.hidden = false;
    p.style.left = Math.min(x, innerWidth - 350) + 'px'; p.style.top = Math.min(y, innerHeight - 330) + 'px';
    if (!o.inline) { p.innerHTML = `<input placeholder="Find a note…">`; const inp = p.querySelector('input'); inp.value = query || ''; inp.focus(); inp.oninput = () => fillPicker(inp.value); inp.onkeydown = pickKeys; }
    fillPicker(query);
    if (o.inline) { editor.ed.addEventListener('keydown', pickKeys, { capture: true }); }
  }
  function fillPicker(q) {
    const p = $('#picker'); [...p.querySelectorAll('.opt')].forEach((x) => x.remove());
    const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    const list = [...S.notes.values()].filter((n) => !n.trashed && n.id !== 'root' && words.every((w) => (n.title || '').toLowerCase().includes(w))).sort((a, b) => (a.title || '').length - (b.title || '').length).slice(0, 8);
    for (const n of list) { const b = S.placesOf(n.id)[0]; const d = document.createElement('div'); d.className = 'opt'; d.dataset.n = n.id; d.innerHTML = `${esc(n.title || 'Untitled')}<small>${esc(b ? S.pathOf(b).slice(0, -1).map((x) => x.title).join(' › ') : '')}</small>`; p.append(d); }
    if (pickOpts.create && q && q.trim()) { const d = document.createElement('div'); d.className = 'opt'; d.dataset.create = q.trim(); d.innerHTML = `＋ New note “${esc(q.trim())}”<small>made inside the note you are in</small>`; p.append(d); }
    p.querySelector('.opt')?.classList.add('on');
  }
  function pickKeys(e) {
    const p = $('#picker'); if (p.hidden) return; const opts = [...p.querySelectorAll('.opt')]; let i = opts.findIndex((o) => o.classList.contains('on'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); opts[i]?.classList.remove('on'); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; opts[i]?.classList.add('on'); }
    else if (e.key === 'Enter' || e.key === 'Tab') { if (opts[i]) { e.preventDefault(); e.stopPropagation(); choose(opts[i]); } }
    else if (e.key === 'Escape') { e.stopPropagation(); hidePicker(); }
  }
  function choose(opt) {
    let id = opt.dataset.n;
    if (opt.dataset.create) { const n = S.newNote({ title: opt.dataset.create }); S.place(n.id, cur.note || (myTree() || {}).id); id = n.id; drawTree(); }
    const cb = pickCb; hidePicker(); cb && cb(id);
  }
  $('#picker').addEventListener('mousedown', (e) => { const o = e.target.closest('.opt'); if (o) { e.preventDefault(); choose(o); } });
  function hidePicker() { $('#picker').hidden = true; pickCb = null; if (editor) editor.ed.removeEventListener('keydown', pickKeys, { capture: true }); }
  function pickNote(title, cb) { const r = $('#page').getBoundingClientRect(); toast(title, 4000); showPicker(r.left + 40, r.top + 80, '', cb); }

  function dialog(title, html, buttons, setup) {
    const back = $('#dialog'), d = back.firstElementChild;
    d.innerHTML = `<header>${title}</header><div class="body">${html}</div><footer></footer>`;
    for (const [label, fn, cls] of buttons) { const b = document.createElement('button'); b.className = 'mc-btn ' + (cls || ''); b.textContent = label; b.onclick = () => { if (!fn || fn() !== false) closeDialog(); }; d.querySelector('footer').append(b); }
    back.hidden = false; setup && setup(d.querySelector('.body'), d);
  }
  function closeDialog() { $('#dialog').hidden = true; }
  $('#dialog').addEventListener('mousedown', (e) => { if (e.target.id === 'dialog') closeDialog(); });
  function ask(title, value, cb) {
    dialog(esc(title), `<input type="text" id="askIn">`, [['Cancel', () => cb(null)], ['OK', () => cb($('#askIn').value), 'mc-primary']], (body) => { const i = $('#askIn', body); i.value = value || ''; i.focus(); i.select(); i.onkeydown = (e) => { if (e.key === 'Enter') { closeDialog(); cb(i.value); } }; });
  }

  // ------------------------------------------------------------------ import / export
  $('#moreBtn').addEventListener('click', (e) => menuAt(e.currentTarget, [
    ['⬇ Bring in from Trilium (.zip)…', () => pickImport(), 'A Trilium export (right-click a note in Trilium › Export › HTML or Markdown). It comes in as a bush beside your tree, in the shape it had in Trilium; nothing in Trilium changes.'],
    ['⬆ Export for Trilium (.zip)…', () => exportTrilium(), 'Write the open note (and what is inside it) in Trilium’s own format: Trilium › Import brings it in'],
    null,
    ['💾 Back up everything (.json)', () => download(new Blob([JSON.stringify(MCTrilium.backup())], { type: 'application/json' }), `mindcraft-backup-${new Date().toISOString().slice(0, 10)}.json`)],
    ['📂 Bring back a backup (.json)…', () => pickImport()],
    null,
    ['🌳 Plant a tree…', () => menuAt(e.currentTarget, PLANT())],
    ['🗑 Trash', showTrash],
    null,
    ['🧪 Fill with a sample forest', () => plantSample(), 'Made-up notes to see how MindCraft looks and works: a tree with a journal, a tree grown from its roots, a second person, a family colony and a bush'],
  ]));
  function plantSample() { MCSample.plant(S); expanded.clear(); for (const b of S.kidsOf('root')) expanded.add(b.id); view = 'forest'; const me = myTree(); const mb = me && S.placesOf(me.id)[0]; if (mb) openBranch(mb.id); else refresh(); toast('A sample forest is planted: made-up notes to try things on. Put them in Trash when you are done.', 6000); }
  const pickImport = () => $('#importFile').click();
  $('#emptyImport').addEventListener('click', pickImport);
  $('#importFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const buf = await f.arrayBuffer();
    if (/\.json$/i.test(f.name)) { try { const n = MCTrilium.restore(JSON.parse(new TextDecoder().decode(buf))); toast(`${n} notes brought back from the backup.`); refresh(); } catch (err) { toast(err.message, 5000); } return; }
    await plantBush(`Trilium — ${f.name.replace(/\.zip$/i, '')}`, f.name, [buf]);
  });
  // Every outside source comes in as a bush beside the trees: its notes keep the shape they had there
  // (order, nesting, clones, labels, links), and you graft from it into your own tree when you want.
  // One source = one bush: several Trilium notebooks from the same Trilium go into the same bush.
  async function plantBush(title, source, zips) {
    let holder = S.kidsOf('root').map((b) => note(b.note)).find((n) => isBush(n) && n.title === title);
    if (!holder) { holder = S.newNote({ title, tags: [{ name: 'bush', value: 'trilium' }, { name: 'source', value: source }, { name: 'imported', value: new Date().toISOString().slice(0, 10) }], html: `<p>A bush: notes brought over from Trilium (${esc(source)}) on ${new Date().toLocaleString()}, kept in the shape they had there. Right-click a note › <b>Graft into my tree</b> to make it part of yours.</p>` }); S.place(holder.id, 'root', 900); }
    const hb = S.placesOf(holder.id)[0];
    dialog('Bringing your Trilium notes over', `<p>${esc(source)}</p><div class="mc-progress"><i id="impBar"></i></div><p id="impText">Reading…</p>`, [], () => {});
    let notes = 0, clones = 0;
    try {
      for (let i = 0; i < zips.length; i++) {
        const r = await MCTrilium.importZip(zips[i], holder.id, (d, t) => { $('#impBar').style.width = Math.round(((i + d / Math.max(t, 1)) / zips.length) * 100) + '%'; $('#impText').textContent = `Part ${i + 1} of ${zips.length}: ${d} of ${t} notes`; });
        notes += r.notes; clones += r.clones;
      }
      closeDialog(); expanded.add(hb.id); openBranch(hb.id); toast(`A bush of ${notes} notes is planted beside your tree${clones ? ` (${clones} live in more than one place, as in Trilium)` : ''}.`, 6000);
    } catch (err) { closeDialog(); toast('Couldn’t read that: ' + err.message, 6000); console.error(err); }
    return { notes, clones };
  }
  // Receiving straight from a Trilium page in the same browser (no file in between): a page on this network opens
  // MindCraft#receive in a frame and posts {type:'mindcraft-bush', title, source, zips:[ArrayBuffer…]}.
  const LAN = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/;
  if (location.hash === '#receive') addEventListener('message', async (e) => {
    if (!LAN.test(e.origin) || !e.data || e.data.type !== 'mindcraft-bush') return;
    await ready;
    const r = await plantBush(String(e.data.title || 'Trilium'), String(e.data.source || e.origin), e.data.zips || []);
    e.source && e.source.postMessage({ type: 'mindcraft-bush-done', ...r }, e.origin);
  });
  async function exportTrilium() {
    flushEdit(); const id = cur.note || (myTree() || {}).id; const blob = await MCTrilium.exportZip([id]);
    download(blob, `${(titleOf(id) || 'notes').replace(/[^\w -]+/g, '_')}-for-trilium.zip`); toast('Saved. In Trilium: right-click where it should go › Import.');
  }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  // ------------------------------------------------------------------ top bar, start
  $('#newBtn').addEventListener('click', () => newNoteIn(cur.note));
  $('#todayBtn').addEventListener('click', today);
  $('#trashBtn').addEventListener('click', showTrash);
  $('#histBtn').addEventListener('click', showHistory);
  $('#sideBtn').addEventListener('click', () => document.body.classList.toggle('side-open'));
  const SAVED = { browser: ['💻 Kept in this browser', 'Log in with your Craft account to keep your notes in your account too'], account: ['☁ Kept in your account', 'Saved in this browser and in your Craft account'], offline: ['⚠ Account away', 'Saved in this browser; your account will get the changes when it answers again'], 'not-allowed': ['💻 This browser only', 'Your account isn’t set up for MindCraft yet: the admin adds it in AccountCraft › People › Apps'] };
  function drawSaved() { const [t, tip] = SAVED[S.status()] || SAVED.browser; $('#saved').textContent = t; $('#saved').title = tip; }
  function showStart() { $('#page').hidden = true; $('#empty').hidden = false; }
  function refresh() { drawTree(); if (cur.note && note(cur.note) && !note(cur.note).trashed) drawPage(); }

  S.on((what, data) => {
    if (what === 'status') drawSaved();
    if (what === 'reload') { ensureForest(); refresh(); toast('Your notes from your account are here.'); }
    if (what === 'error') toast(data, 6000);
    if ((what === 'undo') && window.MCSort && view === 'sort') MCSort.draw();
    if (what === 'history') { $('#undoBtn').disabled = !S.canUndo(); $('#redoBtn').disabled = !S.canRedo(); }
    if (what === 'undo') {
      if (!cur.branch || !S.branches.get(cur.branch) || !note(cur.note) || note(cur.note).trashed) { const b = cur.note && S.placesOf(cur.note)[0]; const me = myTree(); const mb = b || (me && S.placesOf(me.id)[0]); if (mb) { cur.branch = mb.id; cur.note = mb.note; } }
      if (editor && view === 'page') dirty = false;
      refresh(); if (window.MCGraph && (view === 'graph' || view === 'g3d')) MCGraph.show(view === 'g3d' ? '3d' : '2d');
      toast(data === 'before' ? 'Undone. (Redo: Ctrl+Y)' : 'Done again.');
    }
  });
  // Undo / Redo: the buttons, and Ctrl+Z / Ctrl+Y anywhere except while typing in a box or the page (those keep their own undo)
  $('#backBtn').addEventListener('click', () => goHist(back, fwd)); $('#fwdBtn').addEventListener('click', () => goHist(fwd, back));
  addEventListener('keydown', (e) => { if (e.altKey && !e.ctrlKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('input, textarea, [contenteditable="true"]')) { e.preventDefault(); e.key === 'ArrowLeft' ? goHist(back, fwd) : goHist(fwd, back); } });
  addEventListener('mouseup', (e) => { if (e.button === 3) { e.preventDefault(); goHist(back, fwd); } if (e.button === 4) { e.preventDefault(); goHist(fwd, back); } });
  // web links inside notes: Ctrl+click opens them in a new tab; a plain click never takes MindCraft away
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]'); if (!a || a.closest('.mc-ribbon')) return; const h = a.getAttribute('href') || '';
    if (h.startsWith('#') || a.dataset.n || a.dataset.b || a.dataset.peek) return;
    if (!a.closest('.mc-editor, .mcp-win, .mcl-desk, .mcg-card, #page')) return;
    e.preventDefault(); if (e.ctrlKey || e.metaKey || !a.closest('[contenteditable="true"]')) window.open(a.href, '_blank', 'noopener'); else toast('Ctrl+click opens the link in a new tab.');
  }, true);
  const doUndo = () => { flushEdit(); if (!S.undo()) toast('Nothing to undo.'); };
  const doRedo = () => { if (!S.redo()) toast('Nothing to redo.'); };
  $('#undoBtn').addEventListener('click', doUndo); $('#redoBtn').addEventListener('click', doRedo);
  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    e.preventDefault(); if (k === 'y' || e.shiftKey) doRedo(); else doUndo();
  });
  addEventListener('beforeunload', flushEdit);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushEdit(); });

  let ready = null;
  ready = (async function start() {
    if (window.CraftAccount) CraftAccount.button($('#acct')); else $('#acct').hidden = true;
    await S.load(); ensureForest(); drawSaved();
    if (location.hash === '#receive' && window.opener) window.opener.postMessage({ type: 'mindcraft-ready' }, '*');   // only says “ready”, nothing else
    window.MindCraft = { open: openNote, today, search: (q) => { $('#q').value = q; search(q); }, store: S, addTree, plantBush, sproutFrom, view: (v) => { flushEdit(); if (v !== view) remember(); view = v; saveUi(); drawPage(); } };
    // the command layer the ribbon, the peek windows (and an AI) use: every button is one of these
    Object.assign(window.MindCraft, {
      cur: () => ({ ...cur, view }), openBranch, newNoteIn, newBelow: () => { const b = S.branches.get(cur.branch); if (!b || b.parent === 'root') return newNoteIn(cur.note); const nn = S.newNote({ title: '' }); const nb = S.place(nn.id, b.parent, b.pos + 1); S.saveTree(); view = 'page'; openBranch(nb.id, { focusTitle: true }); },
      rename: (id) => ask('Rename', titleOf(id), (t) => { if (t == null) return; const n = note(id); n.title = t; S.saveNote(n); refresh(); }),
      moveTo: (bid) => { const b = S.branches.get(bid); if (!b) return; pickNote('Move this note to…', (to) => { if (S.isInside(to, b.note) || to === b.note) return toast('Not inside itself.'); b.parent = to; b.pos = 99999; S.saveTree(); refresh(); }); },
      alsoPut: (id) => pickNote('Also put this note in… (it stays here too)', (to) => { if (S.isInside(to, id)) return toast('Not inside itself.'); S.place(id, to); toast(`Now also in “${titleOf(to)}”.`); refresh(); }),
      graft: (id) => graft(note(id)), inBush: (bid) => inBush(S.branches.get(bid)), branchToTree, trash: trashNote, showTrash, showHistory,
      addTag: () => $('#addTag').click(), pickImport, exportTrilium, backup: () => download(new Blob([JSON.stringify(MCTrilium.backup())], { type: 'application/json' }), `mindcraft-backup-${new Date().toISOString().slice(0, 10)}.json`),
      sample: plantSample, pickNote, ask, toast, connect, unlink, relLinks, titleOf, iconOf: (id) => iconOf(note(id) || {}, null), textOf, esc,
      isTree: (id) => isTree(note(id)), isBush: (id) => isBush(note(id)), myTree, refresh, drawTree, flushEdit,
      editor: () => editor, linkPicker: () => { if (view !== 'page' || !editor) return toast('Open a page to put a link in it.'); editor.focus(); document.execCommand('insertText', false, '[['); },
      checklist: () => { if (view !== 'page' || !editor) return toast('Open a page first.'); editor.focus(); document.execCommand('insertHTML', false, '<ul class="todo-list"><li><label class="todo-list__label"><input type="checkbox"> </label></li></ul>'); onEdit(); },
      stamp: () => { if (view !== 'page' || !editor) return toast('Open a page first.'); editor.focus(); document.execCommand('insertText', false, new Date().toLocaleString() + ' '); onEdit(); },
      side: () => document.body.classList.toggle('side-hidden'),
      grove: () => grove, rowMenu, undo: doUndo, redo: doRedo, back: () => goHist(back, fwd), forward: () => goHist(fwd, back), inBush: (bid) => { const b = S.branches.get(bid); return !!(b && inBush(b)); }, topOf: (bid) => { const b = S.branches.get(bid); return b ? S.pathOf(b)[0] : null; }, tops: () => topOrder().map((b) => b.note), linksOf: (id) => linksIn(note(id) || {}), relLinks, treeLinks, view_: () => view,
    });
    const b = ui.open && S.branches.get(ui.open);
    if (b && note(b.note) && !note(b.note).trashed) openBranch(b.id);
    else { const me = myTree(); const mb = me && S.placesOf(me.id)[0]; if (mb) { view = 'forest'; openBranch(mb.id); } else { drawTree(); showStart(); } }
    window.dispatchEvent(new CustomEvent('mindcraft-ready'));
  })();
})();
