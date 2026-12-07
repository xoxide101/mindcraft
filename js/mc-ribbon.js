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

  // formatting (MCStyle): galleries open under the button that was clicked
  const ST = () => window.MCStyle;
  const hasT = () => !!(ST() && ST().target());
  const gal = (k) => (b) => ST().menu(k, b);
  const sc = (v) => () => ST().setScope(v);
  const focusBy = (how) => () => { const p = M()._pick && (cur().view === 'tree' || cur().view === 'forest') ? M()._pick : { bid: curBranch(), id: cur().note }; if (cur().view !== 'tree' && cur().view !== 'forest') M().view('tree'); setTimeout(() => { const g = M().grove(); if (g) g[how](p.bid, p.id); }, 80); };
  const own = () => { const t = ST() && ST().target(); return t ? ST().own(t.id) : {}; };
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
      ['Job search', [['New opportunity', '💼', () => window.MCJob && MCJob.newOpportunity(), 'A card for a job you found: paste the posting, fill the rest as you go (it lives in your Job Branch)', null, 'big'], ['New gig', '💸', () => window.MCJob && MCJob.newGig(), 'A card for side work: app work, freelance, odd jobs, selling. Log your days, see what it really pays', null, 'small'], ['Job Branch', '🗂', () => window.MCJob && MCJob.open(), 'Open your Job Branch: Job History, Opportunities, Pursuing prospects, Passed and Cards (made the first time)', null, 'small']]],
      ['Tags', [['Add tag', '#', () => M().addTag(), 'A word to find and group notes by (name=value works too)', has, 'big']]],
      ['History', [['Versions', '🕘', () => M().showHistory(), 'Earlier versions of the open note', has, 'big']]],
      ['Go', [['Back', '‹', () => M().back(), 'Back to where you were (Alt+←)', null, 'small'], ['Forward', '›', () => M().forward(), 'Forward again (Alt+→)', null, 'small'], ['Search', '🔎', () => { const q = document.querySelector('#q'); q.focus(); q.select(); }, 'Find any note (Ctrl+K)', null, 'small'],
        ['My tree', '🏠', () => { const me = M().myTree(); if (me) { M().view('page'); M().open(me.id); } }, 'Open your own tree', null, 'small'], ['The forest', '🌲', view('forest'), 'Everything, side by side', has, 'small'], ['Sort', '📥', view('sort'), 'The Unsorted tray', has, 'small']]],
    ],
    Insert: [
      ['Links', [['Link to a note', '🔗', () => M().linkPicker(), 'Put a link to another note in the page (same as typing [[)', () => has() && page(), 'big'], ['Connect to…', '↔', connectTo, 'Connect the open note to another one way → or both ways ↔ (shown as arrows in the forest)', has, 'big']]],
      ['In the page', [['Checklist', '☑', () => M().checklist(), 'A to-do list with tick boxes', () => has() && page(), 'small'], ['Date and time', '🕒', () => M().stamp(), 'Today’s date and the time, where the cursor is', () => has() && page(), 'small'], ['Tag', '#', () => M().addTag(), 'Add a tag to the open note', has, 'small']]],
    ],
    Format: [
      ['Shape', [['Shape', '⬭', gal('shape'), 'Change the shape of the picked note: mind-map, flowchart and other shapes', hasT, 'big'], ['Quick styles', '✨', gal('quick'), 'A ready-made look: Main idea, Idea, Task, Question…', hasT, 'big']]],
      ['Colours', [['Fill', '🪣', gal('fill'), 'The colour inside the shape', hasT, 'small'], ['Outline', '▭', gal('border'), 'The line around it: colour, width, dashes', hasT, 'small'], ['Text colour', '🅰', gal('ink'), 'The colour and size of the words', hasT, 'small']]],
      ['Text', [['Bigger', '🔠', () => ST().bigger(1), 'Make the note bigger', hasT, 'small'], ['Smaller', '🔡', () => ST().bigger(-1), 'Make the note smaller', hasT, 'small'], ['Bold', '𝐁', () => ST().flip('bold'), 'Bold words', hasT, 'small', () => !!own().bold], ['Italic', '𝐼', () => ST().flip('italic'), 'Slanted words', hasT, 'small', () => !!own().italic]]],
      ['Marks', [['Icon', '🙂', gal('icon'), 'The little picture before its name', hasT, 'small'], ['Markers', '🚩', gal('marker'), 'Priority 1-5, progress, symbols like ✅ ❓ ⭐', hasT, 'small']]],
      ['Branch', [['Branch', '🌿', gal('branch'), 'The colour and line of the branch to it: everything under it follows', hasT, 'small'], ['Boundary', '⬚', gal('boundary'), 'Draw a shape around it and all under it, to group them', hasT, 'small']]],
      ['Apply to', [['This note', '◉', sc('note'), 'Changes go to the picked note only', hasT, 'small', () => ST() && ST().scope() === 'note'], ['It + all under it', '🌳', sc('branch'), 'Changes go to the note and everything under it', hasT, 'small', () => ST() && ST().scope() === 'branch'], ['Its level', '☰', sc('level'), 'Changes go to the note and the notes beside it', hasT, 'small', () => ST() && ST().scope() === 'level']]],
      ['Painter', [['Copy style', '🖌', () => ST().copyStyle(), 'Copy the look of the picked note (Ctrl+Shift+C)', hasT, 'small'], ['Paste style', '📋', () => ST().pasteStyle(), 'Give the picked note the copied look (Ctrl+Shift+V)', hasT, 'small'], ['Clear', '🧹', () => ST().clear(), 'Back to the theme’s look', hasT, 'small']]],
      ['Panes', [['Format pane', '🎨', () => ST().showPane(), 'Everything about the look, in one pane beside the forest', null, 'big'], ['Undo format', '↶', () => ST().undo(), 'Undo the last formatting change (Ctrl+Z in the forest)', null, 'big']]],
    ],
    Design: [
      ['Themes', (window.MCStyle ? MCStyle.THEMES : []).map(([id, n, d]) => [n, { forest: '🌳', rainbow: '🌈', pastel: '🍬', office: '🗂', night: '🌙', paper: '✒️' }[id] || '🎨', () => ST().theme(id), d, null, 'big', () => ST() && ST().themeId() === id])],
      ['Shapes', [['Shapes panel', '🔷', () => { const st = document.querySelector('.mcs-stencil'); if (!st) { M().view('forest'); return M().toast('The Shapes panel is in the Tree and Forest views.'); } st.classList.toggle('min'); localStorage.setItem('mindcraft-stencil', st.classList.contains('min') ? 'min' : 'open'); }, 'Show or hide the Shapes panel: drag a shape onto a note to grow a new one', null, 'big']]],
    ],
    View: [
      ['Show the note as', [['Page', '📄', view('page'), 'The note as a page you write in', has, 'big', () => cur().view === 'page'], ['Cards', '🗂', view('cards'), 'The notes inside it, as cards', has, 'big', () => cur().view === 'cards'], ['Tree', '🌳', view('tree'), 'Its tree, grown: zoom, move around, fold, connect', has, 'big', () => cur().view === 'tree'], ['Forest', '🌲', view('forest'), 'Every tree and bush side by side, touching where they share notes', has, 'big', () => cur().view === 'forest']]],
      ['Organise and explore', [['Sort', '📥', view('sort'), 'The Unsorted tray: suggestions with reasons, preview, commit, put back', has, 'big', () => cur().view === 'sort'], ['Folders', '📁', view('folders'), 'Folders like Trilium or a file explorer: the folders left, what is inside right', has, 'big', () => cur().view === 'folders'], ['Graph', '🕸', view('graph'), 'Knowledge graph: what is linked pulls together; the hubs stand out', has, 'big', () => cur().view === 'graph'], ['3D', '🌳', view('g3d'), 'The forest in 3D: living trees, roots that meet, links glowing between them', has, 'big', () => cur().view === 'g3d'], ['Library', '📚', view('library'), 'Each tree a bookcase, branches its shelves, notes the books; walk in for a round reading room', has, 'big', () => cur().view === 'library']]],
      ['Focus', [['On branch', '🌿', focusBy('focus'), 'Show only this branch, planted as its own tree: everything else steps aside (B in the tree)', has, 'big'], ['On tree', '🌳', focusBy('focusTree'), 'Show only the tree it is in (T in the tree)', has, 'big'], ['On a tree or bush…', '🪴', (b) => { if (cur().view !== 'tree' && cur().view !== 'forest') M().view('forest'); setTimeout(() => { const g = M().grove(); if (g) g.focusMenu(); }, 80); }, 'Pick any tree or bush (a source) to see it alone', null, 'big'], ['Show all of it', '🌳', () => { const g = M().grove && M().grove(); if (g) g.unfocus(); }, 'Back from the focus to the whole tree or forest (Esc)', () => !!(M().grove && M().grove() && M().grove().focused()), 'big']]],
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

  // Contextual tabs, like Office's Picture Format: a coloured tab for the view you are in (and for a website you
  // brought in) appears and is picked for you when you get there, so the ribbon always shows what you can do here.
  const press = (sel) => () => { const b = document.querySelector(sel); if (b) b.click(); };
  const isOn = (sel) => () => !!document.querySelector(sel + '.on');
  const vw = () => cur().view;
  const siteTop = () => { const t = has() && M().topOf(curBranch()); return t && (t.tags || []).some((x) => x.name === 'bush' && x.value === 'site') ? t : null; };
  const siteNote = (prefix) => () => { const t = siteTop(); if (!t) return; const k = M().store.kidsOf(t.id).find((b) => (M().titleOf(b.note) || '').startsWith(prefix)); if (k) { M().view('page'); M().openBranch(k.id); } else M().toast('None here: good news.'); };
  const tagOf = (n, k) => ((n && n.tags) || []).find((x) => x.name === k);
  const realPage = () => { const t = siteTop(); const r = tagOf(t, 'siteRoot'); const p = tagOf(M().store.notes.get(cur().note), 'page'); return r && p ? r.value + p.value : null; };
  const CTX = {
    'Sort Tools': { when: () => vw() === 'sort', groups: [
      ['Bring in', [['Type or paste', '＋', press('#viewSort [data-a=add]'), 'Paste or type information: one note, or one per paragraph or line', null, 'big'], ['Files', '📂', press('#viewSort [data-a=files]'), 'Text files: each becomes a note in Unsorted', null, 'small'], ['Wikipedia', '🌐', press('#viewSort [data-a=web]'), 'An organised dataset from Wikipedia, or a sorting test', null, 'small'], ['A website', '🗂', press('#viewSort [data-a=site]'), 'Map a website from its index.html and plan changes', null, 'small']]],
      ['Suggest and settle', [['Pencil in best guesses', '✏', press('#viewSort [data-a=pencilAll]'), 'The best place for every unsorted note, pencilled in: nothing moves yet', null, 'big'], ['Preview & commit', '👁', press('#viewSort [data-a=review]'), 'Every pencilled place in one list: tick, then commit', null, 'big'], ['Spot groups', '🧩', press('#viewSort [data-a=groups]'), 'Unsorted notes that belong together: a new folder for each group', null, 'big']]],
      ['Look back', [['Sorting log', '🕘', press('#viewSort [data-a=log]'), 'Everything sorted: put any of it back', null, 'small'], ['Score', '📊', press('#viewSort [data-a=score]'), 'How well the sorter did on a test', null, 'small']]],
      ['Show as', [['List', '☰', press('#viewSort [data-mode=list]'), 'Every unsorted note with its suggestions', null, 'small', isOn('#viewSort [data-mode=list]')], ['Stack', '🂠', press('#viewSort [data-mode=stack]'), 'One card at a time: keys 1 2 3', null, 'small', isOn('#viewSort [data-mode=stack]')]]],
    ] },
    'Folder Tools': { when: () => vw() === 'folders', groups: [
      ['New', [['Folder', '📁', press('#viewFolders [data-f=newf]'), 'A new folder in the open folder', null, 'big'], ['Note', '📄', press('#viewFolders [data-f=newn]'), 'A new note in the open folder', null, 'big']]],
      ['Go', [['Back', '⬅', press('#viewFolders [data-f=back]'), 'The folder you were in before (Alt+←)', null, 'small'], ['Up', '⮤', press('#viewFolders [data-f=up]'), 'Up one folder (Backspace)', null, 'small']]],
      ['Show as', [['Details', '☰', press('#viewFolders [data-m=details]'), 'A list you can sort by any column', null, 'small', isOn('#viewFolders [data-m=details]')], ['Big icons', '▦', press('#viewFolders [data-m=icons]'), 'Big icons', null, 'small', isOn('#viewFolders [data-m=icons]')]]],
      ['Tidy up', [['Sort', '📥', view('sort'), 'The Unsorted tray: suggestions where things belong', null, 'big']]],
    ] },
    'Graph Tools': { when: () => vw() === 'graph' || vw() === 'g3d', label: () => (vw() === 'g3d' ? '3D Tools' : 'Graph Tools'), groups: [
      ['Show as', [['Graph', '🕸', view('graph'), 'Flat: what is linked pulls together', null, 'big', () => vw() === 'graph'], ['3D trees', '🌳', () => { M().view('g3d'); setTimeout(press('#viewGraph [data-l=trees]'), 60); }, 'Living trees, roots that meet', null, 'big', () => vw() === 'g3d' && isOn('#viewGraph [data-l=trees]')()], ['3D web', '🌐', () => { M().view('g3d'); setTimeout(press('#viewGraph [data-l=web]'), 60); }, 'A 3D cloud: roots low, leaves high', null, 'big', () => vw() === 'g3d' && isOn('#viewGraph [data-l=web]')()]]],
      ['Find', [['Hubs', '★', press('#viewGraph [data-a=hubs]'), 'The most connected notes', null, 'small'], ['Near', '◎', press('#viewGraph [data-a=near]'), 'Only the picked note and what is near it', null, 'small'], ['Fit', '⤢', press('#viewGraph [data-a=fit]'), 'Everything in view (F)', null, 'small']]],
      ['Move around (3D)', [['Turn', '⟳', press('#viewGraph [data-d=turn]'), 'Dragging turns the forest', () => vw() === 'g3d', 'small', isOn('#viewGraph [data-d=turn]')], ['Move', '✋', press('#viewGraph [data-d=move]'), 'Dragging moves the forest on the screen', () => vw() === 'g3d', 'small', isOn('#viewGraph [data-d=move]')], ['Spin', '🌀', press('#viewGraph [data-c=spin]'), 'Turn slowly when left alone', () => vw() === 'g3d', 'small', () => !!document.querySelector('#viewGraph [data-c=spin]:checked')]]],
    ] },
    'Library Tools': { when: () => vw() === 'library', groups: [
      ['Show as', [['Shelves', '📚', press('#viewLibrary [data-mode=flat]'), 'The bookcases side by side', null, 'big', isOn('#viewLibrary [data-mode=flat]')], ['Walk in', '🏛', press('#viewLibrary [data-mode=room]'), 'A round reading room', null, 'big', isOn('#viewLibrary [data-mode=room]')]]],
      ['Turn', [['Left', '‹', press('#viewLibrary [data-turn="-1"]'), 'The bookcase on the left (←)', null, 'small'], ['Right', '›', press('#viewLibrary [data-turn="1"]'), 'The bookcase on the right (→)', null, 'small']]],
    ] },
    Website: { when: () => !!siteTop(), groups: [
      ['See the site', [['Its map', '📁', () => { const t = siteTop(); M().open(t.id); M().view('folders'); }, 'The pages as folders, the way a visitor finds them', null, 'big'], ['As a graph', '🕸', () => { M().view('graph'); }, 'Which pages link to which', null, 'big']]],
      ['Problems', [['Broken links', '⚠', siteNote('Broken links'), 'Links to pages that are not there', null, 'small'], ['Orphans', '🧭', siteNote('Orphans'), 'Pages nothing links to', null, 'small'], ['Other sites', '🔗', siteNote('Links to other sites'), 'Where the site links out', null, 'small']]],
      ['Plan', [['Plan this page', '☑', () => { M().view('page'); setTimeout(() => { const h = [...document.querySelectorAll('#editor h3')].find((x) => x.textContent.trim() === 'Plan'); if (h) h.scrollIntoView({ block: 'center' }); }, 120); }, 'Its Plan checklist: the changes you want', has, 'big'], ['Priority', '🚩', gal('marker'), 'Mark it: priority, progress, ✅ ❓', hasT, 'small']]],
      ['The real page', [['Open it', '↗', () => { const u = realPage(); if (u) window.open(u, '_blank', 'noopener'); }, 'The page itself, in a new tab', () => !!realPage(), 'big']]],
    ] },
  };
  const ctxTabs = () => Object.keys(CTX).filter((k) => { try { return CTX[k].when(); } catch (e) { return false; } });
  const groupsOf = (t) => (TABS[t] || (CTX[t] && CTX[t].groups) || TABS.Home);
  let ctxSeen = '';
  let tab = localStorage.getItem('mindcraft-ribbon-tab') || 'Home', folded = localStorage.getItem('mindcraft-ribbon-folded') === '1', host;
  function draw() {
    // the contextual tab for where you are: picked for you when you arrive; gone (back to Home) when you leave
    const cx = ctxTabs(); const key = vw() + '|' + cx.join(',');
    if (key !== ctxSeen) { const fresh = cx.find((k) => !ctxSeen.includes(k)); ctxSeen = key; if (fresh && !folded) tab = fresh; }
    if (!TABS[tab] && !cx.includes(tab)) tab = 'Home';
    const typing = document.activeElement && host.contains(document.activeElement) && document.activeElement.closest('.tellme');
    host.innerHTML = `<div class="tabs" role="tablist">${Object.keys(TABS).map((t) => `<button role="tab" data-tab="${t}" class="${t === tab ? 'on' : ''}${t === 'File' ? ' file' : ''}" aria-selected="${t === tab}">${t}</button>`).join('')}${cx.map((t) => `<button role="tab" data-tab="${t}" class="ctx${t === 'Website' ? ' site' : ''}${t === tab ? ' on' : ''}" aria-selected="${t === tab}" title="Tools for ${t === 'Website' ? 'the website you brought in' : 'this view'}">${CTX[t].label ? CTX[t].label() : t}</button>`).join('')}<span class="grow"></span><span class="tellme"><input type="search" placeholder="🔎 Tell me what you want to do…" title="Type what you want (fill, theme, bold, connect…) and pick it (Alt+Q)" aria-label="Tell me what you want to do"><span class="tm-list" hidden></span></span><span class="sp"></span><button class="fold" title="${folded ? 'Show the ribbon (Ctrl+F1)' : 'Fold the ribbon to its tabs (Ctrl+F1)'}">${folded ? '⌄' : '⌃'}</button></div>` +
      (folded ? '' : `<div class="panel" role="tabpanel">${groupsOf(tab).map(([g, items]) => `<div class="group"><div class="items">${group(items)}</div><div class="gname">${g}</div></div>`).join('')}</div>`);
    if (tmQ) { const i = host.querySelector('.tellme input'); i.value = tmQ; if (typing) { i.focus(); tellMe(tmQ); } }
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
      const item = groupsOf(tab).flatMap((g) => g[1]).find((i) => i[0] === b.dataset.i); if (item) { item[2](b); setTimeout(draw, 60); }
    });
    host.addEventListener('dblclick', (e) => { if (e.target.closest('[data-tab]')) { folded = !folded; localStorage.setItem('mindcraft-ribbon-folded', folded ? '1' : '0'); draw(); } });
    addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'F1') { e.preventDefault(); folded = !folded; draw(); } });
    // keep greyed-out buttons and the active view in step with what is open
    M().store.on(() => { clearTimeout(mount.t); mount.t = setTimeout(draw, 120); });
    document.addEventListener('click', (e) => { if (!host.contains(e.target)) { clearTimeout(mount.t); mount.t = setTimeout(draw, 120); } }, true);
  }
  // Tell me: every ribbon command, found by its name or its tip
  let tmQ = '';
  function tellMe(q) {
    const list = host.querySelector('.tm-list'); tmQ = q; q = q.trim().toLowerCase(); if (!q) { list.hidden = true; return; }
    const all = []; for (const t of [...Object.keys(TABS), ...ctxTabs()]) for (const [g, items] of groupsOf(t)) for (const i of items) if ((i[0] + ' ' + i[3] + ' ' + g + ' ' + t).toLowerCase().includes(q)) all.push([t, i]);
    list.innerHTML = all.slice(0, 12).map(([t, i], k) => { const off = i[4] && !i[4](); return `<button data-tm="${k}" ${off ? 'disabled' : ''} title="${i[3]}"><span class="ri">${i[1]}</span> ${i[0]} <small>${t}</small></button>`; }).join('') || '<i>Nothing by that name</i>';
    list.hidden = false; list._items = all;
  }
  window.addEventListener('mindcraft-ready', mount);
  window.addEventListener('mindcraft-ready', () => {
    host.addEventListener('input', (e) => { if (e.target.closest('.tellme')) tellMe(e.target.value); });
    host.addEventListener('keydown', (e) => { if (!e.target.closest('.tellme')) return; if (e.key === 'Escape') { e.target.value = ''; tellMe(''); } if (e.key === 'Enter') { const f = host.querySelector('.tm-list button:not([disabled])'); if (f) f.click(); } });
    host.addEventListener('click', (e) => { const b = e.target.closest('[data-tm]'); if (!b) return; const list = host.querySelector('.tm-list'); const [, i] = list._items[+b.dataset.tm]; list.hidden = true; const inp = host.querySelector('.tellme input'); inp.value = ''; tmQ = ''; i[2](inp); setTimeout(draw, 60); });
    addEventListener('keydown', (e) => { if (e.altKey && (e.key === 'q' || e.key === 'Q')) { e.preventDefault(); const i = host.querySelector('.tellme input'); if (i) i.focus(); } });
  });
})();
