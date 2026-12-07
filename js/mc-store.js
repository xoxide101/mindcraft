/* MindCraft store (window.MCStore): the notes, the tree and earlier versions, kept in this browser (IndexedDB) and,
   when you are logged in with your Craft account, in your account too (AccountCraft, app 'mindcraft').
   The model follows Trilium's, so notes move both ways:
     note    { id, title, type ('text' | 'code' | 'file' | other Trilium types), mime, html, tags: [{ name, value }],
               relations: [{ name, to }], files: [{ name, mime, data (data: URL) }], created, modified, trashed? }
     branch  { id, parent (note id; 'root' at the top), note, pos, prefix }    one note can have several branches = it
             lives in several places (Trilium's clones)
   Keys (browser and account): 'n.ID' a note, 'tree' all branches, 'r.ID' earlier versions of a note (browser only). */
(function () {
  'use strict';
  const APP = 'mindcraft', DB = 'mindcraft', ST = 'kv';
  let db = null;
  const notes = new Map(), branches = new Map(), revs = new Map();
  const listeners = new Set();
  let treeAt = '';   // when the tree (where notes live) last changed here: the newer tree wins when two places meet
  let status = 'browser';

  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  function openDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST);
      r.onsuccess = () => { db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  }
  const os = (mode) => db.transaction(ST, mode).objectStore(ST);
  const idbPut = (k, v) => req(os('readwrite').put(v, k));
  const idbDel = (k) => req(os('readwrite').delete(k));

  const uid = () => { const a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; let s = ''; for (const x of crypto.getRandomValues(new Uint8Array(12))) s += a[x % 62]; return s; };
  const now = () => new Date().toISOString();

  async function load() {
    await openDb();
    const s = os('readonly');
    const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
    keys.forEach((k, i) => {
      if (k.startsWith('n.')) notes.set(k.slice(2), vals[i]);
      else if (k === 'tree') for (const b of vals[i] || []) branches.set(b.id, b);
      else if (k.startsWith('r.')) revs.set(k.slice(2), vals[i]);
      else if (k === 'treeAt') treeAt = vals[i] || '';
    });
    if (!notes.has('root')) { notes.set('root', { id: 'root', title: 'My notes', type: 'text', html: '', tags: [], relations: [], files: [], created: now(), modified: now() }); await idbPut('n.root', notes.get('root')); }
    resetShadow(); acctWatch();
  }

  // ---- saving: the browser at once; the account a moment later (one send per note, the tree as one) ----
  const acctOn = () => !!(window.CraftAccount && CraftAccount.user && CraftAccount.user() && CraftAccount.allowed && CraftAccount.allowed(APP));
  const pending = new Set(); let timer = 0;
  function queue(key) {
    if (!acctOn()) return;
    pending.add(key); clearTimeout(timer); timer = setTimeout(flush, 1200);
  }
  async function flush() {
    const keys = [...pending]; pending.clear();
    for (const k of keys) {
      try {
        if (k === 'tree') { await CraftAccount.put(APP, 'tree', [...branches.values()]); await CraftAccount.put(APP, 'treeAt', treeAt); }
        else if (k.startsWith('n.')) { const n = notes.get(k.slice(2)); if (n) await CraftAccount.put(APP, k, n); else await CraftAccount.remove(APP, k); }
        setStatus('account');
      } catch (e) {
        pending.add(k); setStatus(e && e.status === 403 ? 'not-allowed' : 'offline');
        if (e && e.status === 413) { pending.delete(k); emit('error', `“${(notes.get(k.slice(2)) || {}).title || k}” is too big for your account (over 4 MB): it stays in this browser.`); }
      }
    }
    if (pending.size) { clearTimeout(timer); timer = setTimeout(flush, 15000); }
  }
  function setStatus(s) { if (s !== status) { status = s; emit('status', s); } }

  // ---- Undo / Redo for everything: each save is compared with how it was last time (a shadow copy), and changes that come
  // together (one move, one paste, typing in one note) become one step. Undo puts the 'before' back; Redo the 'after'. ----
  const shadowN = new Map(); let shadowT = '[]'; const undoS = [], redoS = []; let stepAt = 0, stepNote = '', replaying = false;
  const snapTree = () => JSON.stringify([...branches.values()]);
  function resetShadow() { shadowN.clear(); for (const [id, n] of notes) shadowN.set(id, JSON.stringify(n)); shadowT = snapTree(); }
  function record(kind, id, after) {
    if (replaying) return;
    const before = kind === 'tree' ? shadowT : shadowN.get(id);
    if (kind === 'tree') shadowT = after; else shadowN.set(id, after);
    if (before === after) return;
    const t = Date.now(); let step = undoS[undoS.length - 1];
    const typing = kind === 'note' && stepNote === id && t - stepAt < 2000;
    if (!step || (t - stepAt > 450 && !typing)) { step = { at: t, changes: new Map() }; undoS.push(step); if (undoS.length > 200) undoS.shift(); }
    const key = kind === 'tree' ? 'tree' : 'n.' + id;
    if (step.changes.has(key)) step.changes.get(key).after = after; else step.changes.set(key, { before, after });
    stepAt = t; stepNote = kind === 'note' ? id : ''; redoS.length = 0; emit('history');
  }
  function apply(step, which) {
    replaying = true;
    try {
      for (const [key, ch] of step.changes) {
        const v = ch[which];
        if (key === 'tree') { branches.clear(); for (const b of JSON.parse(v)) branches.set(b.id, b); shadowT = v; treeAt = now(); idbPut('tree', [...branches.values()]); idbPut('treeAt', treeAt); queue('tree'); }
        else { const id = key.slice(2); if (v === undefined) { notes.delete(id); shadowN.delete(id); idbDel(key); queue(key); } else { const n = JSON.parse(v); notes.set(id, n); shadowN.set(id, v); idbPut(key, n); queue(key); } }
      }
    } finally { replaying = false; }
    stepAt = 0; emit('undo', which);
  }
  function undo() { const st = undoS.pop(); if (!st) return false; apply(st, 'before'); redoS.push(st); emit('history'); return true; }
  function redo() { const st = redoS.pop(); if (!st) return false; apply(st, 'after'); undoS.push(st); emit('history'); return true; }

  function saveNote(n, { quiet } = {}) { if (!quiet) n.modified = now(); notes.set(n.id, n); record('note', n.id, JSON.stringify(n)); idbPut('n.' + n.id, n); queue('n.' + n.id); emit('note', n.id); }
  let treeTimer = 0;
  function saveTree() { treeAt = now(); record('tree', null, snapTree()); clearTimeout(treeTimer); treeTimer = setTimeout(() => { idbPut('tree', [...branches.values()]); idbPut('treeAt', treeAt); queue('tree'); }, 150); emit('tree'); }
  async function dropNote(id) { notes.delete(id); revs.delete(id); shadowN.delete(id); await idbDel('n.' + id); await idbDel('r.' + id); queue('n.' + id); }

  // ---- pulling from the account when you log in: the newer copy of each note wins; nothing is thrown away ----
  let who = '';
  function acctWatch() {
    const check = () => { const u = window.CraftAccount && CraftAccount.user && CraftAccount.user(); const id = (u && (u.id || u.name)) || ''; if (id && id !== who) pull(); who = id; setStatus(id ? status === 'browser' ? 'account' : status : 'browser'); };
    window.addEventListener('craft-account', check); check();
  }
  async function pull() {
    if (!acctOn()) return;
    try {
      const all = await CraftAccount.all(APP);
      let changed = 0;
      for (const [k, box] of Object.entries(all || {})) {
        const v = box && box.value;
        if (k.startsWith('n.') && v && v.id) {
          const mine = notes.get(v.id);
          if (!mine || (v.modified || '') > (mine.modified || '')) { notes.set(v.id, v); await idbPut(k, v); changed++; }
        }
      }
      // the tree: the newer one wins (so moves and take-outs made elsewhere come through); notes only one side has
      // a place for keep their places, so nothing goes missing
      const theirs = all && all.tree && Array.isArray(all.tree.value) ? all.tree.value : null;
      if (theirs) {
        const theirAt = (all.treeAt && all.treeAt.value) || '';
        const placed = (list) => new Set(list.map((b) => b.note));
        if (theirAt > treeAt) {
          const mine = [...branches.values()]; const tp = placed(theirs);
          const before = JSON.stringify(mine.map((b) => [b.id, b.parent, b.note, b.pos]).sort());
          branches.clear(); for (const b of theirs) branches.set(b.id, b);
          for (const b of mine) if (!tp.has(b.note) && !branches.has(b.id)) branches.set(b.id, b);
          if (JSON.stringify([...branches.values()].map((b) => [b.id, b.parent, b.note, b.pos]).sort()) !== before) changed++;
          treeAt = theirAt;
        } else {
          const mp = placed([...branches.values()]);
          for (const b of theirs) if (!mp.has(b.note) && !branches.has(b.id)) { branches.set(b.id, b); changed++; }
        }
        await idbPut('tree', [...branches.values()]); await idbPut('treeAt', treeAt);
      }
      // what this browser has and the account doesn't: send it up
      for (const id of notes.keys()) if (!all || !all['n.' + id]) queue('n.' + id);
      queue('tree');   // (sends the merged tree, with its time, back up)
      setStatus('account');
      if (changed) { resetShadow(); undoS.length = redoS.length = 0; emit('history'); emit('reload'); }
    } catch (e) { setStatus(e && e.status === 403 ? 'not-allowed' : 'offline'); }
  }

  // ---- earlier versions (kept in this browser: the last 30 of each note) ----
  function addRevision(n) {
    const list = revs.get(n.id) || [];
    const last = list[list.length - 1];
    if (last && last.html === n.html && last.title === n.title) return;
    list.push({ at: now(), title: n.title, html: n.html });
    while (list.length > 30) list.shift();
    revs.set(n.id, list); idbPut('r.' + n.id, list);
  }

  function emit(what, data) { for (const f of listeners) try { f(what, data); } catch (e) { console.error(e); } }

  // ---- tree helpers ----
  const kidsOf = (noteId) => [...branches.values()].filter((b) => b.parent === noteId && notes.has(b.note) && !notes.get(b.note).trashed).sort((a, b) => (a.pos - b.pos) || ((notes.get(a.note).title || '').localeCompare(notes.get(b.note).title || '')));
  const placesOf = (noteId) => [...branches.values()].filter((b) => b.note === noteId && (b.parent === 'root' || (notes.has(b.parent) && !notes.get(b.parent).trashed)));
  function pathOf(branch) {   // [note, …] from the top down to branch's note
    const out = []; let b = branch, guard = 0;
    while (b && guard++ < 64) { out.unshift(notes.get(b.note)); if (b.parent === 'root') break; b = placesOf(b.parent)[0]; }
    return out.filter(Boolean);
  }
  function newNote(fields = {}) { const n = { id: uid(), title: '', type: 'text', mime: 'text/html', html: '', tags: [], relations: [], files: [], created: now(), modified: now(), ...fields }; saveNote(n, { quiet: true }); return n; }
  function place(noteId, parent, pos, prefix) {
    const sibs = kidsOf(parent);
    const b = { id: uid(), parent, note: noteId, pos: pos ?? ((sibs.length ? sibs[sibs.length - 1].pos : 0) + 10), prefix: prefix || '' };
    branches.set(b.id, b); saveTree(); return b;
  }
  function isInside(noteId, maybeAncestor) {   // would putting noteId under maybeAncestor make a loop?
    const seen = new Set(); const stack = [maybeAncestor];
    while (stack.length) { const id = stack.pop(); if (id === noteId) return true; if (seen.has(id)) continue; seen.add(id); for (const b of branches.values()) if (b.note === id) stack.push(b.parent); }
    return false;
  }

  window.MCStore = { undo, redo, canUndo: () => undoS.length > 0, canRedo: () => redoS.length > 0, resetShadow, load, notes, branches, revs, uid, now, saveNote, saveTree, dropNote, addRevision, kidsOf, placesOf, pathOf, newNote, place, isInside, pull, on: (f) => listeners.add(f), status: () => status, acctOn };
})();
