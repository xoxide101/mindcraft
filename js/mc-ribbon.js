/* MCRibbon: an Office-style menu bar and ribbon for MindCraft.
   Tabs: File · Home · Insert · View · Forest · Help. Each tab has labelled groups of big and small buttons, every
   button has a hover tip, and buttons that don't apply to the open note are greyed out (not hidden: things stay put).
   Double-click a tab (or Ctrl+F1) folds the ribbon to just its tabs, like Office. Every button runs a MindCraft
   command (window.MindCraft…), so what a person clicks an AI can call too. */
(function () {
  'use strict';
  const M = () => window.MindCraft;
  const cur = () => M().cur();
  const has = () => !!cur().note;
  const curBranch = () => cur().branch;
  const curIsTop = () => { const c = cur(); const b = c.branch && M().store.branches.get(c.branch); return !!(b && b.parent === 'root'); };
  const curIsTree = () => has() && M().isTree(cur().note);
  const inBush = () => has() && M().inBush(curBranch());
  const page = () => cur().view === 'page';
  const view = (v) => () => M().view(v);
  const plant = (k) => () => M().addTree(k);

  function connectTo() {
    const from = cur().note; if (!from) return;
    M().pickNote(`Connect “${M().titleOf(from)}” to…`, (to) => {
      if (to === from) return;
      const box = document.createElement('div'); box.className = 'mc-mini-choose';
      box.innerHTML = `<b>${M().esc(M().titleOf(from))} and ${M().esc(M().titleOf(to))}</b><button data-c="one">→ One way</button><button data-c="both">↔ Both ways</button><button data-c="back">← The other way</button><button data-c="x">Cancel</button>`;
      document.body.append(box);
      box.onclick = (e) => { const c = e.target.dataset.c; if (!c) return; box.remove(); if (c === 'one') M().connect(from, to, false); if (c === 'both') M().connect(from, to, true); if (c === 'back') M().connect(to, from, false); };
    });
  }
  function shortcuts() {
    const rows = [
      ['Ctrl+K', 'Search every note'], ['Ctrl+Alt+N', 'New note inside the open one'], ['[[', 'In a page: link to another note'],
      ['Click a link / card / search hit', 'Peek at it in a window (Ctrl+click: open as a page)'], ['Esc', 'Close the top peek window'],
      ['Forest: wheel / pinch', 'Zoom where the pointer is'], ['Forest: drag the ground', 'Move around'], ['Forest: double-click', 'Fly in and unfold'],
      ['Forest: drag a note onto another', 'Move it (from a bush: graft it; Ctrl: also put it there)'], ['Forest: Shift-drag', 'Connect two notes, one way or both ways'],
      ['Forest: arrows, Enter, Space, F, 0', 'Walk the tree, open, fold, fly to, show all'], ['Ctrl+F1', 'Fold or unfold the ribbon'],
    ];
    const w = document.createElement('div'); w.className = 'mc-mini-choose wide';
    w.innerHTML = `<b>Ways to work in MindCraft</b><table>${rows.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('')}</table><button data-c="x">Close</button>`;
    document.body.append(w); w.onclick = (e) => { if (e.target.dataset.c) w.remove(); };
  }

  // [label, icon, run, tip, enabled?, size('big'|'small'), active?]
  const TABS = {
    File: [
      ['New', [['New note', '📝', () => M().newNoteIn(cur().note), 'A new note inside the open one (Ctrl+Alt+N)', null, 'big'], ['Today', '📅', () => M().today(), 'Today’s journal page in your tree', null, 'big']]],
      ['Bring in and send out', [['From Trilium', '⬇', () => M().pickImport(), 'A Trilium export (.zip) comes in as a bush beside your tree, in the shape it had there', null, 'big'], ['For Trilium', '⬆', () => M().exportTrilium(), 'Save the open note (and what is inside it) in Trilium’s own format', has, 'big']]],
      ['Keep safe', [['Back up', '💾', () => M().backup(), 'Everything in one .json file', null, 'small'], ['Bring back a backup', '📂', () => M().pickImport(), 'Read a MindCraft backup (.json)', null, 'small'], ['Trash', '🗑', () => M().showTrash(), 'Notes you threw away: bring them back or delete them for good', null, 'small']]],
      ['Try it', [['Sample forest', '🧪', () => M().sample(), 'Made-up notes to see how MindCraft looks and works', null, 'big']]],
    ],
    Home: [
      ['Notes', [['New note', '📝', () => M().newNoteIn(cur().note), 'A new note inside the open one (Ctrl+Alt+N)', null, 'big'], ['New below', '↧', () => M().newBelow(), 'A new note right under the open one', has, 'small'], ['Today', '📅', () => M().today(), 'Today’s journal page', null, 'small']]],
      ['Organise', [['Rename', '✏️', () => M().rename(cur().note), 'Give the open note a new name', has, 'small'], ['Move to…', '↪', () => M().moveTo(curBranch()), 'Move it somewhere else (also: drag it in the outline or the forest)', () => has() && !curIsTop(), 'small'], ['Also put in…', '⇄', () => M().alsoPut(cur().note), 'The same note in a second place too (edit once, changes everywhere)', () => has() && !curIsTop(), 'small'],
        ['Graft into my tree', '🌱', () => M().graft(cur().note), 'From a bush into your tree: it stays in the bush too', inBush, 'small'], ['Make it its own tree', '🌳', () => M().branchToTree(curBranch()), 'This branch becomes a tree of its own, growing from the same roots', () => has() && !curIsTop() && !inBush(), 'small'], ['To trash', '🗑', () => M().trash(cur().note), 'Throw it away (you can bring it back from Trash)', has, 'small']]],
      ['Tags', [['Add tag', '#', () => M().addTag(), 'A word to find and group notes by (name=value works too)', has, 'big']]],
      ['History', [['Versions', '🕘', () => M().showHistory(), 'Earlier versions of the open note', has, 'big']]],
    ],
    Insert: [
      ['Links', [['Link to a note', '🔗', () => M().linkPicker(), 'Put a link to another note in the page (same as typing [[)', () => has() && page(), 'big'], ['Connect to…', '↔', connectTo, 'Connect the open note to another one way → or both ways ↔ (shown as arrows in the forest)', has, 'big']]],
      ['In the page', [['Checklist', '☑', () => M().checklist(), 'A to-do list with tick boxes', () => has() && page(), 'small'], ['Date and time', '🕒', () => M().stamp(), 'Today’s date and the time, where the cursor is', () => has() && page(), 'small'], ['Tag', '#', () => M().addTag(), 'Add a tag to the open note', has, 'small']]],
    ],
    View: [
      ['Show the note as', [['Page', '📄', view('page'), 'The note as a page you write in', has, 'big', () => cur().view === 'page'], ['Cards', '🗂', view('cards'), 'The notes inside it, as cards', has, 'big', () => cur().view === 'cards'], ['Tree', '🌳', view('tree'), 'Its tree, grown: zoom, move around, fold, connect', has, 'big', () => cur().view === 'tree'], ['Forest', '🌲', view('forest'), 'Every tree and bush side by side, touching where they share notes', has, 'big', () => cur().view === 'forest']]],
      ['Windows', [['Outline panel', '☰', () => M().side(), 'Show or hide the outline on the left', null, 'small'], ['Close peeks', '✕', () => window.MCPeek && MCPeek.closeAll(), 'Close the peek windows (pinned ones stay)', () => window.MCPeek && MCPeek.open().length > 0, 'small']]],
    ],
    Forest: [
      ['Plant', [['A person', '🌳', plant('person'), 'A tree is one individual: a person', null, 'big'], ['An AI', '🌲', plant('ai'), 'A tree for one AI', null, 'big'], ['From its roots', '🌱', () => M().sproutFrom(cur().note), 'A new tree from the open tree’s roots, for a subject or a different use', curIsTree, 'big'], ['A colony', '🌴', plant('colony'), 'A group, class or team: grows from roots shared with the individual trees', null, 'big']]],
      ['Sources', [['A bush from Trilium', '🪴', () => M().pickImport(), 'Each outside source is a bush beside the trees, kept in its own shape', null, 'big']]],
      ['Go to', [['My tree', '🏠', () => { const me = M().myTree(); if (me) { M().view('page'); M().open(me.id); } }, 'Open your own tree', null, 'small'], ['The forest', '🌲', view('forest'), 'See everything', has, 'small']]],
    ],
    Help: [
      ['Help', [['Ways to work', '⌨', shortcuts, 'Mouse and keyboard: what does what', null, 'big'], ['What is a tree?', '🌳', () => M().toast('A tree is one individual (you, an AI). Its notes are branches. Trees touch where they share a note; a colony grows from shared roots; a bush is an outside source kept in its own shape.', 9000), 'The idea in one line', null, 'big']]],
    ],
  };

  let tab = localStorage.getItem('mindcraft-ribbon-tab') || 'Home', folded = localStorage.getItem('mindcraft-ribbon-folded') === '1', host;
  function draw() {
    host.innerHTML = `<div class="tabs" role="tablist">${Object.keys(TABS).map((t) => `<button role="tab" data-tab="${t}" class="${t === tab ? 'on' : ''}${t === 'File' ? ' file' : ''}" aria-selected="${t === tab}">${t}</button>`).join('')}<span class="grow"></span><button class="fold" title="${folded ? 'Show the ribbon (Ctrl+F1)' : 'Fold the ribbon to its tabs (Ctrl+F1)'}">${folded ? '⌄' : '⌃'}</button></div>` +
      (folded ? '' : `<div class="panel" role="tabpanel">${TABS[tab].map(([g, items]) => `<div class="group"><div class="items">${group(items)}</div><div class="gname">${g}</div></div>`).join('')}</div>`);
  }
  function group(items) {
    const big = items.filter((i) => i[5] === 'big'), small = items.filter((i) => i[5] !== 'big');
    const btn = (i) => { const [label, icon, , tip, en, size, act] = i; const off = en && !en(); const on = act && act(); return `<button class="${size}${on ? ' on' : ''}" data-i="${label}" title="${tip}${off ? ' — not for the note that is open' : ''}" ${off ? 'disabled' : ''}><span class="ri">${icon}</span><span class="rl">${label}</span></button>`; };
    let out = big.map(btn).join('');
    for (let i = 0; i < small.length; i += 3) out += `<div class="stack">${small.slice(i, i + 3).map(btn).join('')}</div>`;
    return out;
  }
  function mount() {
    host = document.createElement('nav'); host.className = 'mc-ribbon'; host.setAttribute('aria-label', 'Ribbon');
    document.querySelector('.mc-top').after(host); draw();
    host.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]'); if (t) { if (folded) { folded = false; localStorage.setItem('mindcraft-ribbon-folded', '0'); } tab = t.dataset.tab; localStorage.setItem('mindcraft-ribbon-tab', tab); draw(); return; }
      if (e.target.closest('.fold')) { folded = !folded; localStorage.setItem('mindcraft-ribbon-folded', folded ? '1' : '0'); draw(); return; }
      const b = e.target.closest('button[data-i]'); if (!b || b.disabled) return;
      const item = TABS[tab].flatMap((g) => g[1]).find((i) => i[0] === b.dataset.i); if (item) { item[2](); setTimeout(draw, 60); }
    });
    host.addEventListener('dblclick', (e) => { if (e.target.closest('[data-tab]')) { folded = !folded; localStorage.setItem('mindcraft-ribbon-folded', folded ? '1' : '0'); draw(); } });
    addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'F1') { e.preventDefault(); folded = !folded; draw(); } });
    // keep greyed-out buttons and the active view in step with what is open
    M().store.on(() => { clearTimeout(mount.t); mount.t = setTimeout(draw, 120); });
    document.addEventListener('click', (e) => { if (!host.contains(e.target)) { clearTimeout(mount.t); mount.t = setTimeout(draw, 120); } }, true);
  }
  window.addEventListener('mindcraft-ready', mount);
})();
