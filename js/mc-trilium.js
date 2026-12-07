/* MindCraft ⇄ Trilium (window.MCTrilium): bring a Trilium export (.zip, HTML or Markdown) in, and write one back out in
   Trilium's own export format ("!!!meta.json" + a folder per note), so notes can move both ways.
   Kept: the tree and its order, clones (one note in several places → several branches), labels (→ tags), relations,
   links between notes, pictures and other attachments (pictures go inside the note as data, never as loose files),
   code notes. Other Trilium note kinds (canvas, mind map, relation map, mermaid…) are kept as they are, untouched.
     MCTrilium.importZip(arrayBuffer, parentNoteId, onProgress) → { top, notes, clones }
     MCTrilium.exportZip(noteIds) → Blob          MCTrilium.backup() → object      MCTrilium.restore(object) → count */
(function () {
  'use strict';
  const S = () => window.MCStore;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', pdf: 'application/pdf', txt: 'text/plain', json: 'application/json', zip: 'application/zip' };
  const extOf = (n) => (String(n).match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
  const mimeOf = (n, m) => m || MIME[extOf(n)] || 'application/octet-stream';
  function joinPath(dir, rel) {
    const parts = (dir + rel).split('/'); const out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.' && p !== '') out.push(p); }
    return out.join('/');
  }
  const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
  function toDataUrl(bytes, mime) {
    let s = ''; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return `data:${mime};base64,${btoa(s)}`;
  }
  function fromDataUrl(u) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(u); if (!m) return null;
    const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]); const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return { mime: m[1] || 'application/octet-stream', bytes: b };
  }

  // ---- a small Markdown reader (Trilium's Markdown export: headings, lists, code, quotes, links, pictures, bold/italic) ----
  function md(text) {
    const inline = (s) => esc(s)
      .replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, '<img alt="$1" src="$2">')
      .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, '<a href="$2">$1</a>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/__([^_]+)__/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/(^|\W)_([^_\n]+)_/g, '$1<i>$2</i>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>');
    const lines = String(text).replace(/\r/g, '').split('\n'); const out = []; let i = 0;
    while (i < lines.length) {
      const l = lines[i];
      if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
      let m;
      if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
      if (/^\s*([-*+]|\d+\.)\s+/.test(l)) {
        const ordered = /^\s*\d+\./.test(l); const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
          let t = lines[i].replace(/^\s*([-*+]|\d+\.)\s+/, ''); const box = /^\[( |x|X)\]\s+/.exec(t);
          if (box) t = `${box[1] === ' ' ? '☐' : '☑'} ` + t.slice(box[0].length);
          items.push(`<li>${inline(t)}</li>`); i++;
        }
        out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`); continue;
      }
      if (/^>\s?/.test(l)) { const buf = []; while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`); continue; }
      if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (!l.trim()) { i++; continue; }
      const buf = []; while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+\.)\s)/.test(lines[i])) buf.push(lines[i++]);
      out.push(`<p>${inline(buf.join(' '))}</p>`);
    }
    return out.join('\n');
  }

  // ---- import ----
  async function importZip(buf, parentNoteId, onProgress = () => {}) {
    const z = MCZip.read(buf);
    const names = [...z.keys()];
    const metaName = names.find((n) => n.endsWith('!!!meta.json'));
    if (!metaName) return importPlain(z, parentNoteId, onProgress);
    const base = metaName.slice(0, -'!!!meta.json'.length);
    const meta = JSON.parse(await MCZip.text(z.get(metaName)));
    const st = S();
    const idMap = new Map(); const pathToNote = new Map(); const items = []; const clones = [];
    const idFor = (tid) => { if (!idMap.has(tid)) idMap.set(tid, tid && !st.notes.has(tid) && /^[\w-]{1,60}$/.test(tid) ? tid : st.uid()); return idMap.get(tid); };
    (function walk(list, dir, parent) {
      for (const f of list || []) {
        if (f.isClone) { clones.push({ f, parent }); continue; }
        const id = idFor(f.noteId);
        if (f.dataFileName) pathToNote.set(joinPath(dir, f.dataFileName), id);
        items.push({ f, dir, parent, id });
        if (f.children && f.children.length) walk(f.children, f.dirFileName ? dir + f.dirFileName + '/' : dir, id);
      }
    })(meta.files, base, parentNoteId);

    let done = 0;
    for (const it of items) {
      const { f, dir } = it;
      const n = { id: it.id, title: f.title || 'Untitled', type: f.type || 'text', mime: f.mime || 'text/html', html: '', tags: [], relations: [], files: [], created: f.dateCreated || st.now(), modified: f.dateModified || st.now(), from: { app: 'trilium', id: f.noteId } };
      for (const a of f.attributes || []) {
        if (a.type === 'label') n.tags.push({ name: a.name, value: a.value || '' });
        else if (a.type === 'relation') n.relations.push({ name: a.name, to: idMap.get(a.value) || a.value });
      }
      const filePath = f.dataFileName ? joinPath(dir, f.dataFileName) : '';
      const entry = filePath ? z.get(filePath) : null;
      const fileDir = dirOf(filePath);
      if (entry) {
        if (n.type === 'text' || n.type === 'book') {
          const raw = await MCZip.text(entry);
          const isMd = f.format === 'markdown' || /\.md$/i.test(filePath);
          n.html = await fixContent(isMd ? md(raw) : bodyOf(raw, n.title), fileDir, z, pathToNote);
        } else if (n.type === 'code' || n.type === 'mermaid') {
          const raw = await MCZip.text(entry); n.raw = raw; n.html = `<pre><code>${esc(raw)}</code></pre>`;
        } else if (n.type === 'image') {
          const b = await MCZip.bytes(entry); const u = toDataUrl(b, mimeOf(filePath, f.mime)); n.html = `<p><img src="${u}" alt="${esc(n.title)}"></p>`;
        } else if (n.type === 'file') {
          const b = await MCZip.bytes(entry); n.files.push({ name: f.dataFileName, mime: mimeOf(filePath, f.mime), data: toDataUrl(b, mimeOf(filePath, f.mime)) });
          n.html = `<p>📎 ${esc(f.dataFileName)}</p>`;
        } else {
          const b = await MCZip.bytes(entry); n.raw = new TextDecoder().decode(b);
          n.html = `<p><i>A Trilium ${esc(n.type)} note, kept as it was (open it in Trilium to change its drawing).</i></p>`;
        }
      }
      for (const a of f.attachments || []) {   // attachments that are not pictures in the text: keep them on the note
        if (!a.dataFileName) continue; const p = joinPath(dir, a.dataFileName);
        if (n.html.includes(`data-from="${p}"`)) continue;
        const e = z.get(p); if (!e || a.role === 'image') continue;
        const b = await MCZip.bytes(e); n.files.push({ name: a.title || a.dataFileName, mime: mimeOf(p, a.mime), data: toDataUrl(b, mimeOf(p, a.mime)) });
      }
      n.html = n.html.replace(/ data-from="[^"]*"/g, '');
      st.saveNote(n, { quiet: true });
      { const b = { id: st.uid(), parent: it.parent, note: n.id, pos: f.notePosition ?? (done + 1) * 10, prefix: f.prefix || '' }; st.branches.set(b.id, b); }
      done++; if (done % 10 === 0) { onProgress(done, items.length); await new Promise((r) => setTimeout(r, 0)); }
    }
    for (const c of clones) { const id = idMap.get(c.f.noteId); if (id) { const b = { id: st.uid(), parent: c.parent, note: id, pos: c.f.notePosition ?? 999, prefix: c.f.prefix || '' }; st.branches.set(b.id, b); } }
    // relations can point at notes that came later in the file: fix them now
    for (const it of items) { const n = st.notes.get(it.id); let ch = false; for (const r of n.relations) { const m = idMap.get(r.to); if (m && m !== r.to) { r.to = m; ch = true; } } if (ch) st.saveNote(n, { quiet: true }); }
    st.saveTree(); onProgress(items.length, items.length);
    return { notes: items.length, clones: clones.length };
  }

  function bodyOf(html, title) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const ck = doc.querySelector('.ck-content') || doc.querySelector('.content') || doc.body;
    const h1 = ck.querySelector(':scope > h1'); if (h1 && h1.textContent.trim() === String(title).trim()) h1.remove();
    return ck.innerHTML;
  }

  async function fixContent(html, fileDir, z, pathToNote) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html'); const root = doc.body.firstChild;
    for (const a of root.querySelectorAll('a[href]')) {
      const h = a.getAttribute('href');
      if (/^(https?:|mailto:|tel:|#|data:)/i.test(h)) continue;
      const p = joinPath(fileDir, decodeURIComponent(h.split('#')[0]));
      const id = pathToNote.get(p);
      if (id) { a.setAttribute('href', '#n=' + id); a.classList.add('mc-link'); }
    }
    for (const img of root.querySelectorAll('img[src]')) {
      const s = img.getAttribute('src'); if (/^(https?:|data:)/i.test(s)) continue;
      const p = joinPath(fileDir, decodeURIComponent(s)); const e = z.get(p);
      if (e) { img.setAttribute('src', toDataUrl(await MCZip.bytes(e), mimeOf(p))); img.setAttribute('data-from', p); }
    }
    for (const el of root.querySelectorAll('script, style, link, meta')) el.remove();
    return root.innerHTML;
  }

  async function importPlain(z, parentNoteId, onProgress) {   // a zip of .html / .md files without Trilium's meta: folders become the tree
    const st = S(); const files = [...z.keys()].filter((n) => /\.(html?|md|txt)$/i.test(n)).sort();
    const byPath = new Map(); let done = 0;
    const holderFor = (dir) => {
      if (!dir) return parentNoteId; if (byPath.has(dir)) return byPath.get(dir);
      const parent = holderFor(dir.split('/').slice(0, -1).join('/'));
      const name = dir.split('/').pop(); const same = files.find((f) => f.replace(/\.(html?|md|txt)$/i, '') === dir);
      const n = st.newNote({ title: name }); st.place(n.id, parent); byPath.set(dir, n.id); if (same) byPath.set(same, n.id); return n.id;
    };
    for (const f of files) {
      const raw = await MCZip.text(z.get(f)); const stem = f.replace(/\.(html?|md|txt)$/i, ''); const title = stem.split('/').pop();
      let id = byPath.get(f); const html = /\.md$/i.test(f) ? md(raw) : /\.txt$/i.test(f) ? `<p>${esc(raw).replace(/\n/g, '<br>')}</p>` : bodyOf(raw, title);
      if (id) { const n = st.notes.get(id); n.html = html; st.saveNote(n, { quiet: true }); }
      else { const parent = holderFor(stem.split('/').slice(0, -1).join('/')); const n = st.newNote({ title, html }); st.place(n.id, parent); byPath.set(f, n.id); }
      done++; onProgress(done, files.length);
    }
    st.saveTree(); return { notes: files.length, clones: 0 };
  }

  // ---- export, in Trilium's own format ----
  async function exportZip(topIds) {
    const st = S(); const files = []; const meta = { formatVersion: 2, appVersion: 'MindCraft 0.1', files: [] };
    const fileOf = new Map(); const seen = new Set();
    const safe = (t) => (String(t || 'note').replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '_').trim().slice(0, 80) || 'note');
    function plan(noteId, dir, used, prefix, pos) {
      const n = st.notes.get(noteId); if (!n) return null;
      let name = safe(n.title), k = 2; while (used.has(name.toLowerCase())) name = `${safe(n.title)}_${k++}`; used.add(name.toLowerCase());
      if (seen.has(noteId)) return { isClone: true, noteId, notePath: [], title: n.title, prefix: prefix || null, notePosition: pos, dataFileName: null, type: n.type || 'text' };
      seen.add(noteId);
      const entry = { isClone: false, noteId, notePath: [], title: n.title, notePosition: pos, prefix: prefix || null, isExpanded: false, type: n.type || 'text', mime: n.mime || 'text/html', attributes: [], format: 'html', dataFileName: name + '.html', attachments: [] };
      n.tags.forEach((t, i) => entry.attributes.push({ type: 'label', name: t.name, value: t.value || '', isInheritable: false, position: (i + 1) * 10 }));
      n.relations.forEach((r, i) => entry.attributes.push({ type: 'relation', name: r.name, value: r.to, isInheritable: false, position: 1000 + i * 10 }));
      fileOf.set(noteId, dir + name + '.html');
      const kids = st.kidsOf(noteId);
      if (kids.length) { entry.dirFileName = name; const u2 = new Set(); entry.children = kids.map((b) => plan(b.note, dir + name + '/', u2, b.prefix, b.pos)).filter(Boolean); }
      entry._dir = dir; entry._name = name;
      return entry;
    }
    const used = new Set();
    meta.files = topIds.map((id, i) => plan(id, '', used, '', (i + 1) * 10)).filter(Boolean);
    const rel = (fromDir, toPath) => { const a = fromDir.split('/').filter(Boolean), b = toPath.split('/'); let i = 0; while (i < a.length && a[i] === b[i]) i++; return '../'.repeat(a.length - i) + b.slice(i).join('/'); };
    (function write(list) {
      for (const e of list) {
        if (e.isClone) continue;
        const n = st.notes.get(e.noteId); const dir = e._dir; let k = 0;
        let html = n.html || '';
        if (n.type === 'code' || n.type === 'mermaid' || (n.raw && n.type !== 'text')) { files.push({ name: dir + e._name + (n.type === 'code' ? '.txt' : '.dat'), data: n.raw || '' }); e.dataFileName = e._name + (n.type === 'code' ? '.txt' : '.dat'); e.format = undefined; }
        else {
          html = html.replace(/href="#n=([\w-]+)"/g, (m, id) => fileOf.has(id) ? `href="${rel(dir, fileOf.get(id))}"` : m);
          html = html.replace(/src="(data:[^"]+)"/g, (m, u) => {
            const d = fromDataUrl(u); if (!d) return m; const ext = (Object.entries(MIME).find(([, v]) => v === d.mime) || ['bin'])[0];
            const an = `${e._name}_${++k}.${ext}`; files.push({ name: dir + an, data: d.bytes });
            e.attachments.push({ attachmentId: `${e.noteId}a${k}`, title: an, role: 'image', mime: d.mime, position: k * 10, dataFileName: an });
            return `src="${an}"`;
          });
          files.push({ name: dir + e.dataFileName, data: `<html><head><meta charset="utf-8"><title>${esc(n.title)}</title></head><body><div class="content"><h1>${esc(n.title)}</h1><div class="ck-content">${html}</div></div></body></html>` });
        }
        for (const f of n.files || []) { const d = fromDataUrl(f.data); if (!d) continue; const an = `${e._name}_${++k}_${safe(f.name)}`; files.push({ name: dir + an, data: d.bytes }); e.attachments.push({ attachmentId: `${e.noteId}a${k}`, title: f.name, role: 'file', mime: d.mime, position: k * 10, dataFileName: an }); }
        delete e._dir; delete e._name;
        if (e.children) write(e.children);
      }
    })(meta.files);
    files.unshift({ name: '!!!meta.json', data: JSON.stringify(meta, null, 2) });
    return MCZip.write(files);
  }

  // ---- MindCraft's own backup (everything, one file) ----
  function backup() { const st = S(); return { app: 'mindcraft-backup', version: 1, saved: st.now(), notes: [...st.notes.values()], branches: [...st.branches.values()] }; }
  function restore(o) {
    if (!o || o.app !== 'mindcraft-backup') throw new Error('That is not a MindCraft backup file.');
    const st = S(); let n = 0;
    for (const x of o.notes || []) { const mine = st.notes.get(x.id); if (!mine || (x.modified || '') > (mine.modified || '')) { st.saveNote(x, { quiet: true }); n++; } }
    for (const b of o.branches || []) if (!st.branches.has(b.id)) st.branches.set(b.id, b);
    st.saveTree(); return n;
  }

  window.MCTrilium = { importZip, exportZip, backup, restore, md };
})();
