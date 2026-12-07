/* MCSort: help sorting the mess. One tray, 📥 Unsorted, where information lands; the system suggests where each piece belongs
   and why; nothing moves until you say so, and everything can be taken back.
     suggest      worked out live, shown with its reasons (words it shares with a folder, tags, what you sorted before)
     pencil in    a place marked but not settled: it shows faded with ✓ ✕ in Folders; the note stays in Unsorted
     preview      every pencilled place in one list, tick what to keep, then Commit
     commit       the note goes to that folder and leaves Unsorted; the Sorting log keeps it, Put back returns it to Unsorted
                  at any time later (and Ctrl+Z undoes it right away)
     spot groups  unsorted notes that belong together: make a new folder for them (previewed first)
   How it decides, simple to smart: shared words weighted by how rare they are in all your notes (TF-IDF), shared tags,
   and what you did before (each ✓ makes those words lean to that folder, each ✕ keeps that folder away from that note).
   List: every unsorted note with its suggestions.  Stack: one card at a time, keys 1 2 3 = the suggestions, P = pick a
   folder, N = new folder, S or → = skip, ← = back, Delete = to Trash, Ctrl+Z = undo. */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STOP = new Set('the and for are but not you all any can had her was one our out has him his how its may new now old see two way who did get let put say she too use that with have this will your from they know want been good much some time very when come here just like long make many more only over such take than them well were what into also each made most then there these those their which would about after again could every first other should still think where while being under while because through before between does doing down during few further itself more once same than very off yes yet own why don isn thing things really back went even need make made said each ever lot lots https http www com html nbsp quot amp wikipedia wiki'.split(' '));
  const LEARN = 'mindcraft-sort-learn', LOG = 'mindcraft-sort-log', OPT = 'mindcraft-sort';
  const learn = JSON.parse(localStorage.getItem(LEARN) || '{"w":{},"no":{}}');
  const saveLearn = () => localStorage.setItem(LEARN, JSON.stringify(learn));
  let log = JSON.parse(localStorage.getItem(LOG) || '[]');
  const saveLog = () => localStorage.setItem(LOG, JSON.stringify(log.slice(-800)));
  const O = Object.assign({ mode: 'list', direct: false, source: '' }, JSON.parse(localStorage.getItem(OPT) || '{}'));
  const saveO = () => localStorage.setItem(OPT, JSON.stringify(O));
  let host = null, idx = null, dirtyIdx = true, cardAt = 0, groupsShown = null, sugCache = new Map();
  const note = (id) => S().notes.get(id);
  const alive = (id) => { const n = note(id); return n && !n.trashed; };
  const textOf = (n) => (n.html || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ');
  const words = (s) => (String(s || '').toLowerCase().match(/[a-zÀ-ɏ][a-zÀ-ɏ0-9'-]{2,}/g) || []).map((w) => w.replace(/'s$/, '')).filter((w) => !STOP.has(w) && w.length < 30);
  const userTags = (n) => (n.tags || []).filter((t) => !['tree', 'bush', 'inbox', 'source'].includes(t.name) && !(window.MCStyle && MCStyle.isStyleTag(t.name))).map((t) => t.name.toLowerCase());

  // ---------------------------------------------------------------- the tray
  function tray(make) {
    for (const b of S().kidsOf('root')) { const n = note(b.note); if (n && (n.tags || []).some((t) => t.name === 'bush' && t.value === 'inbox')) return n; }
    if (!make) return null;
    const n = S().newNote({ title: 'Unsorted', tags: [{ name: 'bush', value: 'inbox' }, { name: 'mcIcon', value: '📥' }], html: '<p>Everything that comes in lands here first. Open the <b>Sort</b> view to sort it: the system suggests, you decide.</p>' });
    S().place(n.id, 'root'); return n;
  }
  const inTray = () => { const t = tray(); return t ? S().kidsOf(t.id) : []; };
  const trayIds = () => { const t = tray(); const set = new Set(); if (!t) return set; const st = [t.id]; while (st.length) { const id = st.pop(); if (set.has(id)) continue; set.add(id); for (const b of S().kidsOf(id)) st.push(b.note); } return set; };
  const pencils = (noteId) => [...S().branches.values()].filter((b) => b.pencil && b.note === noteId && alive(b.parent));
  const allPencils = () => [...S().branches.values()].filter((b) => b.pencil && alive(b.note) && alive(b.parent));

  // ---------------------------------------------------------------- the index: word weights for notes and folders
  function vec(list, idf) { const m = new Map(); for (const [w, k] of list) m.set(w, (m.get(w) || 0) + k); let L = 0; for (const [w, v] of m) { const x = (1 + Math.log(v)) * (idf.get(w) || 1); m.set(w, x); L += x * x; } L = Math.sqrt(L) || 1; for (const [w, v] of m) m.set(w, v / L); return m; }
  function bag(n, deep) { const out = []; for (const w of words(n.title)) out.push([w, 3]); for (const w of words(textOf(n).slice(0, deep ? 1500 : 4000))) out.push([w, 1]); return out; }
  function build() {
    if (idx && !dirtyIdx) return idx; dirtyIdx = false; sugCache.clear();
    const kids = new Map(); for (const b of S().branches.values()) { if (b.pencil) continue; const n = note(b.note); if (!n || n.trashed) continue; (kids.get(b.parent) || kids.set(b.parent, []).get(b.parent)).push(b.note); }
    const df = new Map(); let N = 0; const skip = trayIds();
    for (const n of S().notes.values()) { if (n.trashed || n.id === 'root') continue; N++; for (const w of new Set(words(n.title + ' ' + textOf(n).slice(0, 4000)))) df.set(w, (df.get(w) || 0) + 1); }
    const idf = new Map(); for (const [w, d] of df) idf.set(w, Math.log((N + 1) / (d + 1)) + 1);
    const folders = []; const placed = new Set(); { const st = ['root']; while (st.length) { const id = st.pop(); for (const k of kids.get(id) || []) if (!placed.has(k)) { placed.add(k); st.push(k); } } }
    for (const n of S().notes.values()) {
      if (n.trashed || n.id === 'root' || skip.has(n.id)) continue;
      const ks = kids.get(n.id) || []; if (!ks.length && !(n.tags || []).some((t) => t.name === 'mcIcon' && t.value === '📁')) continue;
      if (!placed.has(n.id)) continue;
      const list = []; for (const w of words(n.title)) list.push([w, 6]);
      const tags = new Map();
      // its own notes count fully, the notes one level further down much less (else a parent looks like everything)
      const walk = (id, d) => { for (const kid of kids.get(id) || []) { const k = note(kid); if (!k) continue; for (const [w, c] of bag(k, true)) list.push([w, d ? c * 0.3 : c]); for (const t of userTags(k)) tags.set(t, (tags.get(t) || 0) + 1); if (d < 1) walk(k.id, d + 1); } };
      walk(n.id, 0);
      const sub = ks.filter((k) => (kids.get(k) || []).length).length;   // a folder of folders is too general a place
      folders.push({ id: n.id, v: vec(list, idf), tags, size: ks.length, general: ks.length ? sub / ks.length : 0 });
      if (folders.length > 4000) break;
    }
    idx = { idf, folders, kids }; return idx;
  }
  function vecOf(n) { return vec(bag(n), build().idf); }
  const cos = (a, b) => { let s = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a]; for (const [w, v] of x) { const u = y.get(w); if (u) s += v * u; } return s; };
  function suggest(noteId, k = 3) {
    if (sugCache.has(noteId)) return sugCache.get(noteId);
    const n = note(noteId); if (!n) return []; const I = build(); const v = vecOf(n); const tg = userTags(n);
    const no = new Set(learn.no[noteId] || []); const here = new Set(S().placesOf(noteId).filter((b) => !b.pencil).map((b) => b.parent));
    const below = new Set([noteId]); { const st = [noteId]; while (st.length) { const id = st.pop(); for (const k of I.kids.get(id) || []) if (!below.has(k)) { below.add(k); st.push(k); } } }
    const out = [];
    for (const f of I.folders) {
      if (below.has(f.id) || no.has(f.id)) continue;
      let score = 0; const why = [];
      const shared = []; for (const [w, x] of v) { const y = f.v.get(w); if (y) shared.push([w, x * y]); }
      for (const [, c] of shared) score += c;
      shared.sort((a, b) => b[1] - a[1]); if (shared.length) why.push('shares ' + shared.slice(0, 4).map((x) => '“' + x[0] + '”').join(', '));
      let tb = 0; for (const t of tg) if (f.tags.has(t)) { tb += 0.12; why.push('#' + t + ' (' + f.tags.get(t) + ' there)'); } score += Math.min(0.36, tb);
      let lb = 0; for (const [w] of v) { const c = learn.w[w] && learn.w[w][f.id]; if (c) lb += Math.min(5, c) * 0.015; } if (lb > 0.01) { score += Math.min(0.3, lb); why.push('like notes you sorted there before'); }
      score *= 1 - 0.55 * f.general;
      if (score < 0.03) continue;
      out.push({ id: f.id, score, why: why.join(' · '), here: here.has(f.id) });
    }
    out.sort((a, b) => b.score - a.score);
    const top = out.filter((x) => !x.here).slice(0, k);
    sugCache.set(noteId, top); return top;
  }

  // ---------------------------------------------------------------- doing it (and undoing it)
  function pencil(noteId, folderId) {
    const ex = pencils(noteId).find((b) => b.parent === folderId); if (ex) { S().branches.delete(ex.id); S().saveTree(); return null; }
    const b = S().place(noteId, folderId); b.pencil = true; S().saveTree(); return b;
  }
  function commit(noteId, folderId, quiet) {
    let b = pencils(noteId).find((x) => x.parent === folderId);
    if (b) b.pencil = false; else if (!S().placesOf(noteId).some((x) => x.parent === folderId && !x.pencil)) b = S().place(noteId, folderId);
    else b = S().placesOf(noteId).find((x) => x.parent === folderId);
    const t = tray(); const out = []; if (t) for (const x of S().placesOf(noteId)) if (x.parent === t.id) { out.push(x.pos); S().branches.delete(x.id); }
    for (const w of new Set(words(note(noteId).title + ' ' + textOf(note(noteId)).slice(0, 2000)))) { const m = learn.w[w] || (learn.w[w] = {}); m[folderId] = (m[folderId] || 0) + 1; }
    saveLearn(); S().saveTree();
    log.push({ at: Date.now(), note: noteId, to: folderId, b: b && b.id, from: out.length ? 'tray' : '' }); saveLog(); sugCache.delete(noteId);
    if (!quiet) M().toast(`“${M().titleOf(noteId)}” → ${M().titleOf(folderId)}. (Ctrl+Z, or Put back in the Sorting log)`);
  }
  function reject(noteId, folderId) {
    for (const b of pencils(noteId)) if (b.parent === folderId) S().branches.delete(b.id);
    (learn.no[noteId] = learn.no[noteId] || []).push(folderId); saveLearn(); S().saveTree(); sugCache.delete(noteId);
  }
  function putBack(entry) {
    const t = tray(true); const b = entry.b && S().branches.get(entry.b);
    if (b && b.note === entry.note && S().placesOf(entry.note).length > 1) S().branches.delete(b.id);
    else if (b && b.note === entry.note) { b.parent = t.id; b.pos = 99999; b.pencil = false; }
    if (!S().placesOf(entry.note).some((x) => x.parent === t.id)) S().place(entry.note, t.id);
    entry.back = Date.now(); saveLog(); S().saveTree();
  }
  function addToTray(noteId) { const t = tray(true); if (!S().placesOf(noteId).some((b) => b.parent === t.id)) S().place(noteId, t.id); }

  // groups of unsorted notes that belong together
  function spotGroups() {
    const items = inTray().map((b) => ({ b, n: note(b.note) })).filter((x) => x.n); const vs = items.map((x) => vecOf(x.n));
    const par = items.map((_, i) => i); const f = (i) => (par[i] === i ? i : (par[i] = f(par[i])));
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length && j < i + 400; j++) if (cos(vs[i], vs[j]) >= 0.28) par[f(i)] = f(j);
    const g = new Map(); items.forEach((x, i) => { const r = f(i); (g.get(r) || g.set(r, []).get(r)).push(i); });
    return [...g.values()].filter((a) => a.length >= 3).map((a) => {
      const sum = new Map(); for (const i of a) for (const [w, v] of vs[i]) sum.set(w, (sum.get(w) || 0) + v);
      const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 3).map((x) => x[0]);
      return { name: top[0] ? top[0][0].toUpperCase() + top[0].slice(1) : 'Group', words: top, ids: a.map((i) => items[i].n.id) };
    }).sort((x, y) => y.ids.length - x.ids.length).slice(0, 12);
  }

  // ---------------------------------------------------------------- the view
  function mount(el) {
    host = el;
    el.innerHTML = `<div class="mcs2-bar">
      <span class="mcs2-modes" role="group" aria-label="Show as"><button data-mode="list" title="Every unsorted note with its suggestions">☰ List</button><button data-mode="stack" title="One card at a time, like sorting mail: keys 1 2 3">🂠 Stack</button></span>
      <button data-a="add" title="Paste or type information: one note, or one per paragraph or line">＋ Add to Unsorted</button>
      <button data-a="files" title="Bring in text files (.txt .md .html .csv): each becomes a note in Unsorted">📂 Files…</button>
      <button data-a="web" title="Bring in an organised dataset from Wikipedia: as folders, or as a sorting test to see how well MindCraft sorts">🌐 From the web…</button>
      <button data-a="site" title="A website: its folders and files as they really are (the address you give is the root), links as connections, and what can’t be known as questions">🗂 A website…</button>
      <button data-a="score" title="Sorting test: how often the top suggestion is the folder Wikipedia’s editors chose">📊 Score</button>
      <button data-a="pencilAll" title="Pencil in the best suggestion for every unsorted note: nothing moves yet, you see them first">✏ Pencil in best guesses</button>
      <button data-a="review" title="See every pencilled place, tick what to keep, then commit">👁 Preview &amp; commit</button>
      <button data-a="groups" title="Find unsorted notes that belong together and offer a new folder for each group">🧩 Spot groups</button>
      <button data-a="log" title="Everything sorted so far: put any of it back in Unsorted">🕘 Sorting log</button>
      <label title="Straight away: a number key sorts it now (still undoable). Pencil first: a number key only pencils it in; you commit after the preview"><input type="checkbox" data-direct> Sort straight away</label>
      <span class="mcs2-count"></span></div>
      <div class="mcs2-body" tabindex="0"></div>
      <input type="file" class="mcs2-file" multiple accept=".txt,.md,.markdown,.html,.htm,.csv,text/*" hidden>`;
    el.querySelector('[data-direct]').checked = !!O.direct;
    el.querySelector('[data-direct]').addEventListener('change', (e) => { O.direct = e.target.checked; saveO(); });
    el.addEventListener('click', onClick);
    el.querySelector('.mcs2-body').addEventListener('keydown', onKey);
    el.querySelector('.mcs2-file').addEventListener('change', (e) => readFiles([...e.target.files]).then(() => { e.target.value = ''; }));
  }
  function draw() {
    if (!host) return;
    for (const b of host.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === O.mode);
    const items = inTray(); const pc = allPencils().length;
    host.querySelector('.mcs2-count').textContent = `📥 ${items.length} unsorted · ✏ ${pc} pencilled · ✓ ${log.filter((x) => !x.back && Date.now() - x.at < 864e5).length} sorted today`;
    const body = host.querySelector('.mcs2-body');
    if (groupsShown) return drawGroups(body);
    if (!items.length) { body.innerHTML = `<div class="mcs2-empty"><div class="big">📥</div><p><b>Nothing unsorted.</b></p><p>Add information with <b>＋ Add to Unsorted</b> or <b>📂 Files…</b>, or send any note here from its menu (right-click › 📥 Send to Unsorted).<br>The system will suggest where each piece belongs; you decide, and you can always take it back.</p></div>`; return; }
    if (O.mode === 'stack') return drawStack(body, items);
    body.innerHTML = `<table class="mcs2-table"><thead><tr><th>Unsorted</th><th title="Click a suggestion to pencil it in (click again to rub it out); ✓ to commit; ✕ to say no">Where it might go — and why</th><th></th></tr></thead><tbody>${items.map((b) => row(b)).join('')}</tbody></table>`;
  }
  function chip(noteId, s, pc) {
    const on = pc.some((b) => b.parent === s.id); const pct = Math.round(Math.min(1, s.score) * 100);
    return `<span class="mcs2-chip${on ? ' pen' : ''}" data-note="${noteId}" data-to="${s.id}" title="${esc(M().titleOf(s.id))}: ${esc(s.why || '')}${on ? ' — pencilled in' : ''}"><i class="bar" style="--p:${pct}%"></i>${esc(M().iconOf(s.id))} ${esc(M().titleOf(s.id))}${on ? `<button data-ok title="Commit: put it there for real">✓</button><button data-no title="Not there (it learns)">✕</button>` : ''}</span>`;
  }
  function row(b) {
    const n = note(b.note); const sug = suggest(n.id); const pc = pencils(n.id);
    const extra = pc.filter((p) => !sug.some((s) => s.id === p.parent)).map((p) => ({ id: p.parent, score: 0, why: 'pencilled by you' }));
    const txt = textOf(n).replace(/\s+/g, ' ').trim();
    return `<tr data-b="${b.id}"><td class="it"><b data-open="${n.id}" title="Peek at it">${esc(n.title || 'Untitled')}</b><small>${esc(txt.slice(0, 120))}${txt.length > 120 ? '…' : ''}</small></td>
      <td class="sg">${[...sug, ...extra].map((s) => chip(n.id, s, pc)).join('') || '<span class="none">No good guess yet: pick a folder</span>'}<div class="why">${sug[0] ? esc(sug[0].why) : ''}</div></td>
      <td class="act"><button data-pick="${n.id}" title="Choose a folder yourself">📁 Choose…</button><button data-new="${n.id}" title="A new folder for it">＋ Folder</button></td></tr>`;
  }
  function drawStack(body, items) {
    cardAt = Math.max(0, Math.min(cardAt, items.length - 1)); const b = items[cardAt]; const n = note(b.note); const sug = suggest(n.id); const pc = pencils(n.id);
    const txt = textOf(n).replace(/\s+/g, ' ').trim();
    body.innerHTML = `<div class="mcs2-stack"><div class="pile" title="${items.length} cards">${items.slice(cardAt + 1, cardAt + 4).map((_, i) => `<i style="--k:${i + 1}"></i>`).join('')}<div class="card" data-note="${n.id}"><div class="num">${cardAt + 1} / ${items.length}</div><h3>${esc(n.title || 'Untitled')}</h3><div class="txt">${esc(txt.slice(0, 1400)) || '<i>An empty page.</i>'}</div></div></div>
      <div class="choices">${sug.map((s, i) => `<button class="go${pc.some((p) => p.parent === s.id) ? ' pen' : ''}" data-to="${s.id}" data-note="${n.id}" title="${esc(s.why)}"><kbd>${i + 1}</kbd> ${esc(M().iconOf(s.id))} ${esc(M().titleOf(s.id))}<small>${esc(s.why)}</small></button>`).join('') || '<p class="none">No good guess: press P to pick a folder or N for a new one.</p>'}
      <div class="keys"><button data-pick="${n.id}"><kbd>P</kbd> Pick a folder</button><button data-new="${n.id}"><kbd>N</kbd> New folder</button><button data-skip="1"><kbd>S</kbd> Skip</button><button data-back="1"><kbd>←</kbd> Back</button><button data-trash="${n.id}"><kbd>Del</kbd> Trash</button><button data-peek="${n.id}"><kbd>Space</kbd> Peek</button></div>
      <p class="hint">${O.direct ? 'A number sorts it now (Ctrl+Z to undo).' : 'A number pencils it in; <b>👁 Preview &amp; commit</b> settles them all. Tick “Sort straight away” to skip that step.'}</p></div></div>`;
    body.focus({ preventScroll: true });
  }
  function drawGroups(body) {
    const gs = groupsShown;
    body.innerHTML = `<div class="mcs2-groups"><h3>🧩 Groups found in Unsorted <button data-a="closeGroups" title="Back to the list">× Close</button></h3>${gs.length ? gs.map((g, i) => `<div class="grp"><div class="hd"><input value="${esc(g.name)}" data-gname="${i}" title="The new folder’s name"><span>${g.ids.length} notes · ${esc(g.words.join(', '))}</span><button data-gmake="${i}" title="Pick where the new folder goes, then the notes move in (undoable)">📁 Make this folder…</button></div><ul>${g.ids.map((id) => `<li><label><input type="checkbox" checked data-gi="${i}" data-id="${id}"> ${esc(M().titleOf(id))}</label></li>`).join('')}</ul></div>`).join('') : '<p>No clear groups yet: they show up when three or more unsorted notes share their words.</p>'}</div>`;
  }
  function review() {
    const list = allPencils(); const body = host.querySelector('.mcs2-body');
    if (!list.length) return M().toast('Nothing pencilled in yet: click a suggestion, or ✏ Pencil in best guesses.');
    body.innerHTML = `<div class="mcs2-review"><h3>👁 Preview: ${list.length} pencilled place${list.length === 1 ? '' : 's'}</h3><p>Untick anything that’s wrong. Commit puts the ticked ones in their folders and takes them out of Unsorted. You can undo (Ctrl+Z) or put any back later from the Sorting log.</p>
      <table class="mcs2-table"><thead><tr><th><input type="checkbox" checked data-all title="All or none"></th><th>Note</th><th>→ Folder</th><th>Why</th></tr></thead><tbody>${list.map((b) => { const s = suggest(b.note, 8).find((x) => x.id === b.parent); return `<tr><td><input type="checkbox" checked data-rv="${b.id}"></td><td>${esc(M().titleOf(b.note))}</td><td>${esc(M().iconOf(b.parent))} ${esc(S().pathOf(S().placesOf(b.parent)[0] || {}).map((p) => p.title).join(' › ') || M().titleOf(b.parent))}</td><td class="dim">${esc(s ? s.why : 'pencilled by you')}</td></tr>`; }).join('')}</tbody></table>
      <div class="btns"><button class="pri" data-a="commitTicked">✓ Commit ticked</button><button data-a="rubTicked" title="Remove the ticked pencil marks (nothing moves)">🧽 Rub out ticked</button><button data-a="closeReview">Cancel</button></div></div>`;
  }
  function showLog() {
    const body = host.querySelector('.mcs2-body'); const L = [...log].reverse().filter((x) => alive(x.note)).slice(0, 300);
    body.innerHTML = `<div class="mcs2-review"><h3>🕘 Sorting log <button data-a="closeReview">× Close</button></h3>${L.length ? `<table class="mcs2-table"><thead><tr><th>When</th><th>Note</th><th>→ Folder</th><th></th></tr></thead><tbody>${L.map((x) => `<tr class="${x.back ? 'dim' : ''}"><td class="dim">${new Date(x.at).toLocaleString()}</td><td>${esc(M().titleOf(x.note))}</td><td>${esc(alive(x.to) ? M().titleOf(x.to) : '(gone)')}</td><td>${x.back ? 'put back' : `<button data-putback="${x.at}" title="Take it out of that folder and back into Unsorted">↩ Put back</button>`}</td></tr>`).join('')}</tbody></table>` : '<p>Nothing sorted yet.</p>'}</div>`;
  }
  async function readFiles(files) {
    let k = 0;
    for (const f of files) {
      const t = await f.text(); const name = f.name.replace(/\.[^.]+$/, '');
      const html = /\.html?$/i.test(f.name) ? (new DOMParser().parseFromString(t, 'text/html').body.innerHTML) : t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
      const n = S().newNote({ title: name, html, tags: [{ name: 'source', value: 'file:' + f.name }] }); addToTray(n.id); k++;
    }
    M().drawTree(); draw(); M().toast(`${k} file${k === 1 ? '' : 's'} in Unsorted.`);
  }
  function addText() {
    const d = document.createElement('div'); d.className = 'mcs2-add';
    d.innerHTML = `<h3>＋ Add to Unsorted</h3><textarea placeholder="Paste or type anything: notes, a list, an email, an article…"></textarea>
      <div class="row"><label title="How to cut it into notes">Make <select><option value="one">one note</option><option value="para" selected>a note per paragraph</option><option value="line">a note per line</option></select></label><span class="grow"></span><button data-x="cancel">Cancel</button><button class="pri" data-x="ok">Add</button></div>`;
    host.querySelector('.mcs2-body').prepend(d); d.querySelector('textarea').focus();
    d.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return; if (x === 'cancel') return d.remove();
      const t = d.querySelector('textarea').value.trim(); if (!t) return d.remove(); const how = d.querySelector('select').value;
      const parts = how === 'one' ? [t] : t.split(how === 'line' ? /\n+/ : /\n\s*\n+/).map((s) => s.trim()).filter(Boolean);
      for (const p of parts.slice(0, 2000)) { const first = p.split('\n')[0]; const title = first.length > 80 ? first.slice(0, 77) + '…' : first; const rest = how === 'one' || first.length > 80 ? p : p.split('\n').slice(1).join('\n'); const n = S().newNote({ title, html: rest ? rest.split(/\n{2,}/).map((q) => `<p>${esc(q).replace(/\n/g, '<br>')}</p>`).join('') : '' }); addToTray(n.id); }
      d.remove(); M().drawTree(); draw(); M().toast(`${parts.length} note${parts.length === 1 ? '' : 's'} in Unsorted.`);
    });
  }
  function choose(noteId, to, keep) { if (O.direct) commit(noteId, to); else if (keep && pencils(noteId).some((b) => b.parent === to)) M().toast('Kept pencilled in: ' + M().titleOf(to)); else { const b = pencil(noteId, to); M().toast(b ? `Pencilled in: ${M().titleOf(to)}. (Preview & commit when ready)` : 'Pencil mark rubbed out.'); } }
  function after() { M().drawTree(); draw(); }
  function onClick(e) {
    const m = e.target.closest('[data-mode]'); if (m) { O.mode = m.dataset.mode; saveO(); groupsShown = null; return draw(); }
    const c = e.target.closest('.mcs2-chip'); if (c) {
      if (e.target.closest('[data-ok]')) { commit(c.dataset.note, c.dataset.to); return after(); }
      if (e.target.closest('[data-no]')) { reject(c.dataset.note, c.dataset.to); M().toast('Not there: it will remember.'); return after(); }
      const b = pencil(c.dataset.note, c.dataset.to); M().toast(b ? 'Pencilled in: ✓ to commit, ✕ to say no.' : 'Pencil mark rubbed out.'); return after();
    }
    const go = e.target.closest('.go[data-to]'); if (go) { choose(go.dataset.note, go.dataset.to, true); if (O.direct) { /* the card left the pile */ } else cardAt++; return after(); }
    const o = e.target.closest('[data-open]'); if (o && window.MCPeek) return MCPeek.show(o.dataset.open);
    const pk = e.target.closest('[data-pick]'); if (pk) { const id = pk.dataset.pick; return M().pickNote('Where does “' + M().titleOf(id) + '” go?', (to) => { if (to === id || S().isInside(to, id)) return M().toast('Not inside itself.'); choose(id, to); after(); }); }
    const nw = e.target.closest('[data-new]'); if (nw) return newFolderFor([nw.dataset.new]);
    if (e.target.closest('[data-skip]')) { cardAt++; return draw(); }
    if (e.target.closest('[data-back]')) { cardAt = Math.max(0, cardAt - 1); return draw(); }
    const tr = e.target.closest('[data-trash]'); if (tr) { M().trash(tr.dataset.trash); return after(); }
    const pe = e.target.closest('[data-peek]'); if (pe && window.MCPeek) return MCPeek.show(pe.dataset.peek);
    const pb = e.target.closest('[data-putback]'); if (pb) { const x = log.find((y) => String(y.at) === pb.dataset.putback); if (x) { putBack(x); M().toast('Back in Unsorted.'); M().drawTree(); showLog(); draw2(); } return; }
    const gm = e.target.closest('[data-gmake]'); if (gm) { const i = +gm.dataset.gmake; const ids = [...host.querySelectorAll(`[data-gi="${i}"]:checked`)].map((x) => x.dataset.id); const name = host.querySelector(`[data-gname="${i}"]`).value.trim(); return newFolderFor(ids, name); }
    if (e.target.matches('[data-all]')) { for (const x of host.querySelectorAll('[data-rv]')) x.checked = e.target.checked; return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'add') addText();
    if (a === 'web' && window.MCWeb) { groupsShown = null; MCWeb.open(host.querySelector('.mcs2-body'), () => draw()); }
    if (a === 'score' && window.MCWeb) showScore();
    if (a === 'site' && window.MCSite) { groupsShown = null; MCSite.open(host.querySelector('.mcs2-body'), () => draw()); }
    if (a === 'files') host.querySelector('.mcs2-file').click();
    if (a === 'pencilAll') { let k = 0; for (const b of inTray()) { const s = suggest(b.note)[0]; if (s && !pencils(b.note).some((p) => p.parent === s.id)) { const nb = S().place(b.note, s.id); nb.pencil = true; k++; } } S().saveTree(); after(); M().toast(k ? `${k} pencilled in. Nothing has moved: 👁 Preview & commit when ready (Ctrl+Z rubs them all out).` : 'No good guesses to pencil in.'); }
    if (a === 'review') review();
    if (a === 'closeReview') draw();
    if (a === 'commitTicked') { const ids = [...host.querySelectorAll('[data-rv]:checked')].map((x) => S().branches.get(x.dataset.rv)).filter(Boolean); for (const b of ids) commit(b.note, b.parent, true); M().toast(`${ids.length} sorted. Ctrl+Z undoes it; the Sorting log can put any back.`); after(); }
    if (a === 'rubTicked') { const ids = [...host.querySelectorAll('[data-rv]:checked')].map((x) => x.dataset.rv); for (const id of ids) S().branches.delete(id); S().saveTree(); M().toast(`${ids.length} pencil mark${ids.length === 1 ? '' : 's'} rubbed out.`); after(); }
    if (a === 'groups') { groupsShown = spotGroups(); draw(); }
    if (a === 'closeGroups') { groupsShown = null; draw(); }
    if (a === 'log') showLog();
  }
  function showScore() {
    const r = MCWeb.score(); const body = host.querySelector('.mcs2-body'); const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
    if (!r.total && !r.done) return M().toast('No sorting test yet: 🌐 From the web… › “as a sorting test”.');
    body.innerHTML = `<div class="mcs2-review"><h3>📊 Sorting test <button data-a="closeReview">× Close</button></h3>
      <p>The test notes came from Wikipedia with the folder its editors chose kept aside. This is how MindCraft does against them.</p>
      <div class="mcs2-score"><div><b>${pct(r.top, r.total)}</b><span>top suggestion right<br>(${r.top} of ${r.total} still unsorted)</span></div><div><b>${pct(r.near, r.total)}</b><span>right folder somewhere in its 3 suggestions</span></div><div><b>${pct(r.doneRight, r.done)}</b><span>of the ${r.done} you sorted went where Wikipedia has them</span></div></div>
      <p class="dim">Wikipedia’s own folders overlap (an article can fit two), so 100% isn’t the goal: look at the misses in the list and judge if they are wrong or just another good place. Each ✓ and ✕ you give teaches it, so run Score again after sorting some.</p></div>`;
  }
  const draw2 = () => { const c = host.querySelector('.mcs2-count'); const items = inTray(); c.textContent = `📥 ${items.length} unsorted · ✏ ${allPencils().length} pencilled`; };
  function newFolderFor(ids, name) {
    if (!ids.length) return;
    M().ask('A new folder — its name', name || '', (t) => {
      if (t == null) return; t = t.trim() || 'New folder';
      M().pickNote('Where does the new folder “' + t + '” go? (pick its parent)', (parent) => {
        const f = S().newNote({ title: t, tags: [{ name: 'mcIcon', value: '📁' }] }); S().place(f.id, parent);
        for (const id of ids) commit(id, f.id, true);
        groupsShown = groupsShown ? spotGroups() : null; M().toast(`“${t}” made with ${ids.length} note${ids.length === 1 ? '' : 's'}. Ctrl+Z undoes it.`); after();
      });
    });
  }
  function onKey(e) {
    if (O.mode !== 'stack' || groupsShown || e.target.closest('input,textarea,select')) return;
    const items = inTray(); const b = items[cardAt]; if (!b) return; const id = b.note;
    if (/^[1-9]$/.test(e.key)) { const s = suggest(id)[+e.key - 1]; if (!s) return; choose(id, s.id, true); if (!O.direct) cardAt++; after(); }
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowRight') { cardAt++; draw(); }
    else if (e.key === 'ArrowLeft') { cardAt = Math.max(0, cardAt - 1); draw(); }
    else if (e.key === 'p' || e.key === 'P') host.querySelector('[data-pick]')?.click();
    else if (e.key === 'n' || e.key === 'N') newFolderFor([id]);
    else if (e.key === 'Delete') { M().trash(id); after(); }
    else if (e.key === ' ') { if (window.MCPeek) MCPeek.show(id); }
    else return;
    e.preventDefault();
  }
  addEventListener('mindcraft-ready', () => S().on((what) => { if (what === 'note' || what === 'tree' || what === 'undo' || what === 'reload') { dirtyIdx = true; sugCache.clear(); } }));
  window.MCSort = { mount, draw, isMounted: () => !!host, tray, addToTray, suggest: (id) => suggest(id).map((s) => ({ ...s, title: M().titleOf(s.id) })), pencil, commit, reject, putBack, spotGroups, log: () => log, count: () => inTray().length };
})();
