/* MCSite: bring in a website to see how it is built and plan changes to it.
   The folder or address given is the root. With the server's folder list (site-tree.php) or a folder on this computer,
   the map is physical: folders are sections, files are pages and sheets, links are connections of a stated kind, and
   what the files can't tell is a question. Without a folder list it falls back to following links, and says so. */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PAGE = /\.(html?|php|md)$/i;
  function parse(html, path) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const links = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => h && !/^(mailto:|tel:|javascript:|#)/i.test(h));   // (before <noscript> goes: its links are real too)
    const uses = [...doc.querySelectorAll('script[src]')].map((x) => x.getAttribute('src')).concat([...doc.querySelectorAll('link[href]')].filter((x) => /stylesheet/i.test(x.rel)).map((x) => x.getAttribute('href'))).filter(Boolean);
    for (const x of doc.querySelectorAll('script,style,noscript,template')) x.remove();
    const title = (doc.querySelector('title')?.textContent || doc.querySelector('h1')?.textContent || path.split('/').pop() || 'Page').trim().replace(/\s+/g, ' ').slice(0, 120);
    const heads = [...doc.querySelectorAll('h1,h2,h3')].map((h) => [+h.tagName[1], h.textContent.trim().replace(/\s+/g, ' ')]).filter((h) => h[1]).slice(0, 60);
    const text = (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
    return { title, heads, links, uses, text, words: text ? text.split(' ').length : 0 };
  }
  // resolve a link against the page it is on; returns the site path ('dir/page.html') or null when it leaves the site
  function resolve(href, from, root, dirIndex) {
    try { const u = new URL(href, root + from); if (!u.href.startsWith(root)) return { out: u.href }; let p = decodeURIComponent(u.pathname.slice(new URL(root).pathname.length)); if (dirIndex && (p === '' || p.endsWith('/'))) p += 'index.html'; return { path: p }; } catch (e) { return null; }
  }
  async function crawl(start, get, all, say, withFiles) {
    const pages = new Map(), parent = new Map(), queue = [start], broken = [], outside = new Set(), files = new Map(); parent.set(start, null);
    while (queue.length && pages.size < 400) {
      const p = queue.shift(); if (pages.has(p)) continue;
      const html = await get(p); if (html == null) { pages.set(p, null); continue; }
      const info = parse(html, p || 'index'); info.to = []; pages.set(p, info); say(`Reading pages… ${pages.size}`);
      info.files = [];
      if (withFiles) for (const h of info.uses || []) { const r = resolve(h.split('?')[0], p, get.root, false); if (!r || r.out || !r.path) continue; info.files.push(r.path); if (!files.has(r.path)) files.set(r.path, null); }
      for (const h of info.links) {
        const r = resolve(h, p, get.root, get.dirIndex); if (!r) continue; if (r.out) { outside.add(r.out.split('#')[0]); continue; }
        if (!PAGE.test(r.path) && !(r.path === '' || r.path.endsWith('/'))) continue;
        info.to.push(r.path);
        if (!parent.has(r.path)) { parent.set(r.path, p); queue.push(r.path); }
      }
    }
    for (const [p, info] of pages) if (info) for (const t of info.to) if (pages.has(t) && pages.get(t) === null) broken.push([p, t]);
    const orphans = all ? all.filter((p) => PAGE.test(p) && !pages.has(p)) : [];
    for (const p of orphans.slice(0, 300)) { const html = await get(p); if (html != null) { const info = parse(html, p); info.to = []; info.orphan = true; pages.set(p, info); parent.set(p, '__orphans'); } }
    let k = 0; for (const f of [...files.keys()].slice(0, 300)) { say(`Reading the files the pages use… ${++k} of ${Math.min(300, files.size)}`); files.set(f, await (get.raw || get)(f)); }
    return { pages, parent, broken, outside: [...outside].slice(0, 300), orphans, files };
  }
  function build(name, root, res) {
    const bush = S().newNote({ title: 'Site: ' + name, tags: [{ name: 'bush', value: 'site' }, { name: 'mcIcon', value: '🗂' }, { name: 'source', value: 'website' }, ...(/^https?:/.test(root) ? [{ name: 'siteRoot', value: root }] : [])],
      html: `<p>The site at <b>${esc(root)}</b>, brought in ${new Date().toLocaleString()}: ${[...res.pages.values()].filter(Boolean).length} pages, read from its index.html by following the links.</p><p>Each page has a <b>Plan</b> checklist for the changes you want. Use the Folders, Tree and Graph views to see how it hangs together, markers for priority, and move notes to plan a new layout.</p>` });
    S().place(bush.id, 'root');
    const id = new Map(); let links = 0;
    const holder = (title, icon, html) => { const n = S().newNote({ title, tags: [{ name: 'mcIcon', value: icon }], html }); S().place(n.id, bush.id); return n.id; };
    const orphanId = res.orphans.length ? holder('Orphans: nothing links to these', '🧭', '<p>Pages in the folder that no other page links to. Link them in, or remove them.</p>') : null;
    // pages in the order found, so parents exist before their children
    for (const [p, info] of res.pages) {
      if (!info) continue;
      const toc = info.heads.length ? `<h3>Headings</h3><ul>${info.heads.map(([l, t]) => `<li style="margin-left:${(l - 1) * 16}px">${esc(t)}</li>`).join('')}</ul>` : '';
      const n = S().newNote({ title: info.title, tags: [{ name: 'source', value: 'website' }, { name: 'page', value: p }],
        html: `<p><b>File:</b> ${esc(p || '(start page)')} · ${info.words.toLocaleString()} words · ${info.to.length} links to pages here</p>${toc}<h3>Plan</h3><ul class="todo-list"><li><label class="todo-list__label"><input type="checkbox"> </label></li></ul><h3>Text</h3><p>${esc(info.text.slice(0, 1500))}${info.text.length > 1500 ? '…' : ''}</p>` });
      id.set(p, n.id);
      const par = res.parent.get(p); const pid = par === '__orphans' ? orphanId : par != null ? id.get(par) : bush.id;
      S().place(n.id, pid || bush.id);
    }
    // the files each page uses (scripts, styles): one sheet each, inside the first page that uses it; other pages get a ‘uses’ link
    const fid = new Map(); let sheets = 0;
    for (const [p, info] of res.pages) if (info) for (const f of info.files || []) {
      if (fid.has(f)) { const a = id.get(p), b = fid.get(f); if (a && b && b !== -1) M().connect(a, b, false, 'uses'); continue; }
      const txt = res.files && res.files.get(f); if (txt == null) { fid.set(f, -1); res.broken.push([p, f]); continue; }
      const n = S().newNote({ title: f.split('/').pop(), tags: [{ name: 'source', value: 'website' }, { name: 'file', value: f }, { name: 'mcIcon', value: /\.css$/i.test(f) ? '🎨' : '📜' }], html: sheet(f, txt) });
      S().place(n.id, id.get(p) || bush.id); fid.set(f, n.id); sheets++;
    }
    for (const [p, info] of res.pages) if (info) { const seen = new Set([res.parent.get(p) != null ? id.get(res.parent.get(p)) : null]); for (const t of info.to) { const a = id.get(p), b = id.get(t); if (!a || !b || a === b || seen.has(b)) continue; seen.add(b); if (S().placesOf(b).some((x) => x.parent === a)) continue; M().connect(a, b, false, 'links to'); links++; if (seen.size > 40) break; } }
    if (res.broken.length) holder(`Broken links (${res.broken.length})`, '⚠', `<ul>${res.broken.slice(0, 300).map(([a, b]) => `<li><b>${esc(a || '(start page)')}</b> → ${esc(b)} (not there)</li>`).join('')}</ul>`);
    if (res.outside.length) holder(`Links to other sites (${res.outside.length})`, '🔗', `<ul>${res.outside.map((u) => `<li><a href="${esc(u)}">${esc(u)}</a></li>`).join('')}</ul>`);
    S().saveTree();
    return { bush: bush.id, pages: id.size, links, sheets, broken: res.broken.length, orphans: res.orphans.length };
  }
  // one file as a sheet: what it is, what it defines, then its text (the first part of a big one)
  const MAXT = 30000;
  function sheet(f, txt) {
    const lines = txt.split('\n').length, kb = (txt.length / 1024).toFixed(1);
    let defs = [];
    if (/\.m?js$/i.test(f)) { const re = /(?:^|[\s;{}])(?:async\s+)?function\s+([\w$]+)|window\.([\w$]+)\s*=|(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:function|\([^)]*\)\s*=>|[\w$]+\s*=>)/g; let m; const seen = new Set(); while ((m = re.exec(txt)) && defs.length < 120) { const d = m[1] || (m[2] && 'window.' + m[2]) || m[3]; if (!seen.has(d)) { seen.add(d); defs.push(d); } } }
    else if (/\.css$/i.test(f)) defs = [...new Set((txt.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+(?=\{)/g) || []).map((x) => x.trim().split(/\s+/)[0].split(':')[0]).filter((x) => /^[.#]/.test(x)))].slice(0, 120);
    return `<p><b>File:</b> ${esc(f)} · ${lines.toLocaleString()} lines · ${kb} KB</p>`
      + (defs.length ? `<h3>${/\.css$/i.test(f) ? 'Styles it names' : 'What it defines'} (${defs.length}${defs.length >= 120 ? '+' : ''})</h3><p>${defs.map((d) => `<code>${esc(d)}</code>`).join(' · ')}</p>` : '')
      + `<h3>Plan</h3><ul class="todo-list"><li><label class="todo-list__label"><input type="checkbox"> </label></li></ul>`
      + `<h3>Text${txt.length > MAXT ? ` (the first ${(MAXT / 1024).toFixed(0)} KB of ${kb} KB)` : ''}</h3><pre><code>${esc(txt.slice(0, MAXT))}</code></pre>`;
  }
  // the text of a script or style as a sheet shows it: what it defines, then the text itself
  function codeView(f, txt) { const h = sheet(f, txt); const i = h.indexOf('<h3>Plan</h3>'), j = h.indexOf('<h3>Text'); return (h.slice(h.indexOf('</p>') + 4, i) + h.slice(j)).trim(); }

  // ================================================================ the physical map
  // Where a page lives is not a guess: its folder is its home. Folders are sections, files are pages and sheets, a folder's
  // own index page IS the folder. Links never move anything: they are connections, each saying what it is (links to,
  // uses script, uses style, shows inside, redirects to, imports, asks the server, launcher card). What can't be known from
  // the files (a page nothing links to, a link to a file that isn't there, server code that wasn't run, a shared file in
  // several versions) is written down as a question, not filled in.
  const SECRET = /(^|[-_.])(config|settings?|secrets?|credentials?|passwords?|private)([-_.]|$)|\.server\.php$|\.account\.php$|^env\b/i;
  const SKIPD = new Set(['node_modules', 'vendor', 'data', 'private', 'models', 'upstream', 'libraries', 'plans', 'staff-lists', 'projects', 'sites', 'engines', 'build', 'bench', 'logs', 'cache', 'tmp', 'temp', 'backups', 'backup', 'phpmyadmin', 'cgi-bin']);
  const WANT = /\.(html?|php|md|m?js|css)$/i, READ = /\.(html?|md|m?js|css)$/i, CODE = /\.(m?js|css)$/i, PAGEX = /\.(html?|php|md)$/i;
  const INDEX = ['index.html', 'index.htm', 'index.php', 'default.html'];
  const size = (s) => s >= 1048576 ? (s / 1048576).toFixed(1) + ' MB' : (s / 1024).toFixed(1) + ' KB';
  const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(16) + '-' + s.length; };
  const REACH = new Set(['links to', 'redirects to', 'shows inside', 'uses script', 'uses style', 'imports', 'runs in the background', 'launcher card', 'starts at', 'sends a form to', 'asks the server']);
  // what one page, script or style points at, and how (the kind is what the browser will do with it)
  function refsOf(text, path) {
    const out = [];
    const js = (t) => {
      for (const m of t.matchAll(/\bimport\s+(?:[\w$*{}\s,]+?\s+from\s+)?['"]([^'"]+)['"]/g)) out.push(['imports', m[1]]);
      for (const m of t.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(['imports', m[1]]);
      for (const m of t.matchAll(/\bnew\s+(?:Shared)?Worker\(\s*['"]([^'"]+)['"]/g)) out.push(['runs in the background', m[1]]);
      for (const m of t.matchAll(/\bfetch\(\s*['"`]([^'"`$]+)['"`]/g)) out.push(['asks the server', m[1]]);
      for (const m of t.matchAll(/location(?:\.href)?\s*=\s*['"]([^'"]+)['"]|location\.(?:replace|assign)\(\s*['"]([^'"]+)['"]/g)) out.push(['redirects to', m[1] || m[2]]);
    };
    if (/\.m?js$/i.test(path)) js(text);
    else if (/\.css$/i.test(path)) { for (const m of text.matchAll(/@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g)) out.push(['uses style', m[1]]); }
    else if (/\.md$/i.test(path)) { for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) out.push(['links to', m[1]]); }
    else {
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const at = (sel, attr, kind) => { for (const x of doc.querySelectorAll(sel)) { const v = x.getAttribute(attr); if (v) out.push([kind, v]); } };
      at('a[href], area[href]', 'href', 'links to'); at('script[src]', 'src', 'uses script');
      for (const x of doc.querySelectorAll('link[href]')) { const rl = (x.getAttribute('rel') || '').toLowerCase(); if (rl.includes('stylesheet')) out.push(['uses style', x.getAttribute('href')]); else if (/preload/.test(rl)) out.push(['uses script', x.getAttribute('href')]); }
      at('iframe[src], frame[src], embed[src]', 'src', 'shows inside'); at('object[data]', 'data', 'shows inside'); at('form[action]', 'action', 'sends a form to');
      const mr = doc.querySelector('meta[http-equiv="refresh" i]'); if (mr) { const m = (mr.getAttribute('content') || '').match(/url\s*=\s*['"]?([^'";]+)/i); if (m) out.push(['redirects to', m[1].trim()]); }
      for (const s of doc.querySelectorAll('script:not([src])')) js(s.textContent);
    }
    return out.filter(([, h]) => h && !/^(mailto:|tel:|javascript:|data:|blob:|#|\$\{)/i.test(h.trim()));
  }
  function pageInfo(t, p) {
    if (/\.md$/i.test(p)) { const heads = [...t.matchAll(/^(#{1,3})\s+(.+)$/gm)].map((m) => [m[1].length, m[2].trim()]).slice(0, 60); const text = t.replace(/[#*_`>\[\]()]/g, ' ').replace(/\s+/g, ' ').trim(); return { title: heads[0] ? heads[0][1] : p.split('/').pop(), heads, text, words: text ? text.split(' ').length : 0 }; }
    return parse(t, p);
  }
  async function physical(name, root, list, read, live, say) {
    const files = new Map(list.files.filter((f) => WANT.test(f.p) && !SECRET.test(f.p.split('/').pop()) && !f.p.split('/').slice(0, -1).some((x) => SKIPD.has(x.toLowerCase()))).map((f) => [f.p, { ...f }]));
    const dirSet = new Set(['']); for (const d of list.dirs || []) if (!d.split('/').some((x) => SKIPD.has(x.toLowerCase()))) dirSet.add(d);
    for (const p of files.keys()) { let d = p; while (d.includes('/')) { d = d.slice(0, d.lastIndexOf('/')); dirSet.add(d); } }
    const dirs = [...dirSet].sort((a, b) => (a ? a.split('/').length : 0) - (b ? b.split('/').length : 0) || a.localeCompare(b));
    const parentDir = (p) => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    const idxOf = (d) => INDEX.map((i) => (d ? d + '/' : '') + i).find((p) => files.has(p));
    const L = list.launcher || {};
    // read what can be read without running anything: pages, scripts, styles (server code is not run, except a folder's own
    // index page, which is exactly what any visitor gets)
    const queue = [...files.keys()].filter((p) => (READ.test(p) || (live && /(^|\/)index\.php$/i.test(p))) && (files.get(p).s || 0) <= 1.5 * 1048576).slice(0, 3000);
    const total = queue.length, text = new Map(); let n = 0;
    const worker = async () => { while (queue.length) { const p = queue.shift(); const t = await read(p); if (t != null) text.set(p, t); if (++n % 25 === 0) say(`Reading the files… ${n} of ${total}`); } };
    await Promise.all(Array.from({ length: 6 }, worker));
    for (const [p, f] of files) if (!f.h && CODE.test(p) && text.has(p)) f.h = fnv(text.get(p));
    say('Building the map…');
    const notes = new Map(), kindOf = new Map(), rel = new Map(), reached = new Set(['']), questions = { unreached: [], broken: [], versions: [], cut: list.cut || [], notRead: 0 };
    const infos = new Map(); for (const [p, t] of text) if (PAGEX.test(p)) infos.set(p, pageInfo(t, p));
    // the root: the content given IS the root (move the map anywhere later; it keeps knowing where its files live)
    const rIdx = idxOf('');
    const bush = S().newNote({ title: 'Site: ' + name, tags: [{ name: 'bush', value: 'site' }, { name: 'mcIcon', value: '🗂' }, { name: 'source', value: 'website' }, live ? { name: 'siteRoot', value: root } : { name: 'siteFolder', value: root }, ...(rIdx ? [{ name: 'page', value: rIdx }] : [])] });
    S().place(bush.id, 'root'); notes.set('', bush); kindOf.set('', 'folder');
    for (const d of dirs) { if (!d) continue;
      const lj = L[d] || null, ix = idxOf(d), ii = ix && infos.get(ix);
      const title = lj && lj.name ? lj.name : d.split('/').pop();   // (its real name; a launcher card is the only thing that names a folder otherwise)
      const nn = S().newNote({ title, tags: [{ name: 'source', value: 'website' }, { name: 'folder', value: d }, { name: 'mcIcon', value: (lj && lj.icon) || '📁' }, ...(ix ? [{ name: 'page', value: ix }] : []), ...(lj && lj.group ? [{ name: 'group', value: String(lj.group) }] : [])] });
      S().place(nn.id, (notes.get(parentDir(d)) || bush).id); notes.set(d, nn); kindOf.set(d, 'folder');
    }
    const order = [...files.keys()].sort();
    for (const p of order) { const d = parentDir(p); if (idxOf(d) === p) { notes.set(p, notes.get(d)); continue; } if (!PAGEX.test(p)) continue;
      const ii = infos.get(p); const nn = S().newNote({ title: (ii && ii.title) || p.split('/').pop(), tags: [{ name: 'source', value: 'website' }, { name: 'page', value: p }, { name: 'mcIcon', value: /\.php$/i.test(p) ? '⚙' : /\.md$/i.test(p) ? '📝' : '📄' }] });
      S().place(nn.id, notes.get(d).id); notes.set(p, nn); kindOf.set(p, 'page'); }
    for (const p of order) { if (!CODE.test(p)) continue;
      const nn = S().newNote({ title: p.split('/').pop(), tags: [{ name: 'source', value: 'website' }, { name: 'file', value: p }, { name: 'mcIcon', value: /\.css$/i.test(p) ? '🎨' : '📜' }] });
      S().place(nn.id, notes.get(parentDir(p)).id); notes.set(p, nn); kindOf.set(p, 'file'); }
    // connections, each with its kind
    const base = live ? root : 'https://site.invalid/' + encodeURIComponent(name) + '/';
    const rb = new URL(base);
    const where = (href, from) => { try { const u = new URL(href.trim(), base + from); if (u.origin !== rb.origin) return { out: u.href.split('#')[0] }; if (!u.pathname.startsWith(rb.pathname)) return { up: u.pathname }; return { path: decodeURIComponent(u.pathname.slice(rb.pathname.length)).replace(/\/+$/, '') }; } catch (e) { return null; } };
    const outside = new Map(); let links = 0;
    const link = (from, to, kind) => { const a = notes.get(from), b = notes.get(to); if (!a || !b || a === b) return; const k = a.id + '>' + b.id + '>' + kind; if (rel.has(k)) return; rel.set(k, [a, b.id, kind]); links++; if (REACH.has(kind) && kind !== 'asks the server') reached.add(to); };
    for (const [p, t] of text) {
      for (const [kind, href] of refsOf(t, p)) {
        const w = where(href, p); if (!w) continue;
        if (w.out) { if (!outside.has(w.out)) outside.set(w.out, new Set()); outside.get(w.out).add(p); continue; }
        if (w.up) continue;   // (elsewhere on this server, above this map's root)
        let q = w.path; if (dirSet.has(q)) q = idxOf(q) || q;
        if (notes.has(q)) { link(p, q, kind); continue; }
        const last = q.split('/').pop();
        if (q.split('/').some((x) => SKIPD.has(x.toLowerCase()) || /^[._@]/.test(x)) || SECRET.test(last)) continue;   // (private or settings: not shown, not a question)
        if (WANT.test(last) || (kind === 'links to' && !/\.\w{2,5}$/.test(last))) questions.broken.push([p, href, kind]);
      }
    }
    // launcher cards: a folder's launcher.json puts it on the launcher page of the folder above, and names its start page
    for (const d of dirs) { const lj = L[d]; if (!lj || !d) continue; const up = parentDir(d); link(idxOf(up) || up, idxOf(d) || d, 'launcher card');
      if (lj.entry) { const e = (d + '/' + lj.entry).replace(/\/+$/, ''); const ee = dirSet.has(e) ? (idxOf(e) || e) : e; if (notes.has(ee)) link(idxOf(d) || d, ee, 'starts at'); else questions.broken.push([d + '/launcher.json', lj.entry, 'starts at']); } }
    // questions: what the files can't answer
    for (const [p, k] of kindOf) if (k === 'page' && !reached.has(p)) questions.unreached.push(p);
    for (const d of dirs) if (d && !reached.has(d) && !reached.has(idxOf(d))) { const has = [...kindOf].some(([p, k]) => k !== 'folder' && parentDir(p) === d && reached.has(p)); if (idxOf(d) && !has) questions.unreached.push(d + '/'); }
    questions.notRead = [...files.keys()].filter((p) => /\.php$/i.test(p) && !text.has(p)).length;
    // shared parts: the same file (same fingerprint) in more than one folder; same name with another fingerprint is only a maybe
    const byName = new Map(); for (const [p, f] of files) if (CODE.test(p)) { const b = p.split('/').pop(); if (!byName.has(b)) byName.set(b, []); byName.get(b).push(f); }
    const parts = [];
    for (const [nm, arr] of byName) { if (arr.length < 2) continue; const vs = new Map(); for (const f of arr) { const h = f.h || '?'; if (!vs.has(h)) vs.set(h, []); vs.get(h).push(f); }
      if (![...vs].some(([h, a]) => h !== '?' && a.length > 1)) continue;
      const list2 = [...vs.values()].map((a) => ({ fs: a, m: Math.max(...a.map((f) => f.m || 0)) })).sort((x, y) => y.fs.length - x.fs.length || y.m - x.m);
      parts.push([nm, list2]); if (list2.length > 1) questions.versions.push([nm, list2]); }
    // the notes' text, now that everything is known
    const A = (p) => { const nn = notes.get(p); return nn ? `<a href="#n=${nn.id}">${esc(p || '(the root)')}</a>` : esc(p); };
    const plan = '<h3>Plan</h3><ul class="todo-list"><li><label class="todo-list__label"><input type="checkbox"> </label></li></ul>';
    const toc = (ii) => ii && ii.heads.length ? `<h3>Headings</h3><ul>${ii.heads.map(([l, t]) => `<li style="margin-left:${(l - 1) * 16}px">${esc(t)}</li>`).join('')}</ul>` : '';
    const excerpt = (ii) => ii && ii.text ? `<h3>Text</h3><p>${esc(ii.text.slice(0, 1500))}${ii.text.length > 1500 ? '…' : ''}</p>` : '';
    for (const d of dirs) { const nn = notes.get(d); const ix = idxOf(d), ii = ix && infos.get(ix), lj = L[d];
      const inside = [...kindOf].filter(([p, k]) => p && parentDir(p) === d); const sub = inside.filter(([, k]) => k === 'folder').length, pg = inside.filter(([, k]) => k === 'page').length, fl = inside.filter(([, k]) => k === 'file').length;
      const head = d ? `<p><b>Folder:</b> ${esc(d)}/ · ${sub} folder${sub === 1 ? '' : 's'}, ${pg + (ix ? 1 : 0)} page${pg + (ix ? 1 : 0) === 1 ? '' : 's'}, ${fl} file${fl === 1 ? '' : 's'}${ix ? ` · its own page: <b>${esc(ix.split('/').pop())}</b>${ii && ii.title ? ` “${esc(ii.title)}”` : ''}${/\.php$/i.test(ix) ? ' (server code)' : ''}` : ' · <i>no index page of its own</i>'}</p>` : '';
      const lauh = lj ? `<p><b>Launcher card:</b> ${esc(lj.icon || '')} ${esc(lj.name || '')}${lj.group ? ` · group “${esc(lj.group)}”` : ''}${lj.about ? ` · ${esc(lj.about)}` : ''}${lj.status ? ` · ${esc(lj.status)}` : ''}</p>` : '';
      if (!d) { const q = questions.unreached.length + questions.broken.length + questions.versions.length + questions.cut.length;
        nn.html = `<p>The site at <b>${esc(root)}</b>, mapped ${new Date().toLocaleString()} from its real folders: ${dirs.length - 1} folders, ${[...kindOf.values()].filter((k) => k === 'page').length + dirs.filter((x) => idxOf(x)).length} pages, ${[...kindOf.values()].filter((k) => k === 'file').length} scripts and styles, ${links} connections${q ? `, <b>${q} questions</b>` : ''}.</p>
          <h3>How this map was made</h3><ul><li>This address is the root of the map. You can move the map under anything later; it still finds its files.</li><li>Each folder is a section, each file a page or a sheet, exactly where it lives. A folder’s own index page is the folder itself.</li><li>Links don’t move anything: they are connections, each saying what it is (links to, uses script, uses style, shows inside, redirects to, imports, asks the server, launcher card, starts at).</li><li>Nothing is guessed: what the files can’t tell is listed under ❓ Questions.</li><li>Scripts and styles are read from the server when you open them, so they are never an old copy.</li></ul>${lauh}${toc(ii)}${plan}${excerpt(ii)}`;
      } else nn.html = head + lauh + toc(ii) + plan + excerpt(ii);
    }
    for (const [p, k] of kindOf) { if (k === 'folder') continue; const nn = notes.get(p), f = files.get(p), ii = infos.get(p);
      const line = `<p><b>File:</b> ${esc(p)} · ${size(f.s || 0)}${f.m ? ` · changed ${new Date(f.m * 1000).toLocaleDateString()}` : ''}${/\.php$/i.test(p) && !text.has(p) ? ' · server code: not run, so what it shows is not known here' : ''}</p>`;
      if (k === 'page') nn.html = line + toc(ii) + plan + excerpt(ii);
      else nn.html = line + plan + (live ? `<div class="mc-live" data-file="${esc(p)}"><p class="dim">The file is read from the server when you open it here.</p></div>` : (text.has(p) ? codeView(p, text.get(p)) : '<p class="dim">Not read (too big).</p>'));
    }
    const holder = (title, icon, html) => { const h = S().newNote({ title, tags: [{ name: 'mcIcon', value: icon }, { name: 'source', value: 'website' }], html }); S().place(h.id, bush.id); return h; };
    if (parts.length) { const hp = holder(`Shared parts (${parts.length})`, '🧩', `<p>Files that are the same in more than one folder (matched by their fingerprint, not their name).</p>`);
      for (const [nm, vs] of parts) { const all = vs.flatMap((v) => v.fs);
        const pn = S().newNote({ title: nm, tags: [{ name: 'mcIcon', value: '🧩' }, { name: 'source', value: 'website' }], html: `<p><b>${all.length} copies</b>${vs.length > 1 ? `, <b>${vs.length} versions</b> ❓` : ', all the same'}</p>${vs.map((v, i) => `<h3>${vs.length > 1 ? `Version ${i + 1}${i === 0 ? ' (most copies)' : ''}` : 'Copies'} · ${size(v.fs[0].s || 0)} · newest ${v.m ? new Date(v.m * 1000).toLocaleDateString() : '?'}</h3><ul>${v.fs.map((f) => `<li>${A(f.p)}</li>`).join('')}</ul>`).join('')}` });
        S().place(pn.id, hp.id); vs.forEach((v, i) => v.fs.forEach((f) => { const b = notes.get(f.p); if (b) { rel.set(pn.id + '>' + b.id, [pn, b.id, i === 0 ? 'same file' : 'another version']); links++; } })); } }
    const qn = questions.unreached.length + questions.broken.length + questions.versions.length + questions.cut.length;
    if (qn || questions.notRead) holder(`❓ Questions (${qn})`, '❓', [
      questions.unreached.length ? `<h3>Nothing links here: how is it reached? (${questions.unreached.length})</h3><p class="dim">A script may open it, it may be bookmarked, or it may not be used at all. The files can’t say which.</p><ul>${questions.unreached.slice(0, 400).map((p) => `<li>${A(p.replace(/\/$/, '')) }</li>`).join('')}</ul>` : '',
      questions.broken.length ? `<h3>Points to something that isn’t there (${questions.broken.length})</h3><ul>${questions.broken.slice(0, 400).map(([a, h, k]) => `<li>${A(a)} ${esc(k)} <b>${esc(h)}</b></li>`).join('')}</ul>` : '',
      questions.versions.length ? `<h3>One shared file, several versions (${questions.versions.length})</h3><p class="dim">Meant to be the same everywhere? Then some copies are behind.</p><ul>${questions.versions.map(([nm, vs]) => `<li><b>${esc(nm)}</b>: ${vs.length} versions in ${vs.reduce((s, v) => s + v.fs.length, 0)} copies</li>`).join('')}</ul>` : '',
      questions.cut.length ? `<h3>Not listed in full (${questions.cut.length})</h3><p class="dim">Too deep or too many files; these folders stop early.</p><ul>${questions.cut.slice(0, 100).map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : '',
      questions.notRead ? `<p class="dim">${questions.notRead} server-code files (.php) were listed but not run: running one can change things, so what they show or link to is not known here.</p>` : ''].join(''));
    if (outside.size) holder(`Links to other sites (${outside.size})`, '🔗', `<ul>${[...outside].slice(0, 400).map(([u, from]) => `<li><a href="${esc(u)}">${esc(u)}</a> <span class="dim">from ${[...from].slice(0, 3).map(A).join(', ')}</span></li>`).join('')}</ul>`);
    for (const [, [a, to, kind]] of rel) { a.relations = a.relations || []; a.relations.push({ name: 'link', to, value: kind }); }
    for (const nn of new Set(notes.values())) S().saveNote(nn, { quiet: true });
    S().saveTree();
    return { bush: bush.id, pages: [...kindOf.values()].filter((k) => k === 'page').length + dirs.filter((x) => idxOf(x)).length, sheets: [...kindOf.values()].filter((k) => k === 'file').length, folders: dirs.length - 1, links, questions: qn };
  }
  function open(box, done) {
    const d = document.createElement('div'); d.className = 'mcw';
    const here = location.origin + location.pathname.replace(/[^/]*\/[^/]*$/, '');
    d.innerHTML = `<h3>🗂 A website: see how it’s built, plan changes <button data-x="close" title="Close">×</button></h3>
      <p class="dim">The folder or address you give is the root. Its folders become sections and its files pages, exactly where they live; links become connections that say what they are (a link, a script, a style, a redirect…). What the files can’t tell is listed under ❓ Questions.</p>
      <div class="row"><button data-x="folder" class="pri" title="Pick the website’s folder on this computer">📁 A website folder…</button><span class="dim">or</span>
      <label>Address on this server <input class="url" value="${esc(here)}" title="A folder on this same server, e.g. /craft/ (other servers can’t be read from a page)"></label><button data-x="web">🌐 Read it</button></div>
      <div class="say dim"></div><input type="file" class="dir" webkitdirectory multiple hidden>`;
    box.prepend(d);
    const say = (t) => { d.querySelector('.say').textContent = t; };
    const done2 = (name, r) => { d.remove(); M().drawTree();
      M().toast(`“${name}” mapped from its folders: ${r.folders} folders, ${r.pages} pages, ${r.sheets} scripts and styles, ${r.links} connections${r.questions ? `, ${r.questions} questions (❓)` : ''}.`, 9000);
      M().open(r.bush); done && done(r); };
    d.querySelector('.dir').addEventListener('change', async (e) => {
      const files = [...e.target.files]; if (!files.length) return;
      const top = files[0].webkitRelativePath.split('/')[0]; const map = new Map();
      for (const f of files) map.set(f.webkitRelativePath.slice(top.length + 1), f);
      // the folder as it is on disk: its files, its folders, and the launcher cards in it
      try {
        const list = { files: [], dirs: [], launcher: {}, cut: [] };
        for (const [p, f] of map) {
          if (/(^|\/)launcher\.json$/i.test(p)) { try { list.launcher[p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''] = JSON.parse(await f.text()); } catch (err) { /* a broken card: left out */ } }
          if (p.split('/').some((x) => /^[._@]/.test(x))) continue;
          list.files.push({ p, s: f.size, m: Math.round(f.lastModified / 1000) });
        }
        say('Reading the files…');
        done2(top, await physical(top, top, list, async (p) => { const f = map.get(p); return f ? f.text() : null; }, false, say));
      } catch (err) { say('Stopped: ' + err.message); }
    });
    d.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
      if (x === 'close') return d.remove();
      if (x === 'folder') return d.querySelector('.dir').click();
      if (x !== 'web') return;
      let u; try { u = new URL(d.querySelector('.url').value.trim(), location.href); } catch (err) { return say('That isn’t a web address.'); }
      if (u.origin !== location.origin) return say(`Only this server (${location.origin}) can be read from here: the browser forbids reading other sites. Save that site to a folder and use 📁 instead.`);
      const folder = u.pathname.replace(/[^/]*$/, ''); const name = folder.replace(/\/$/, '').split('/').pop() || u.host;
      say('Asking the server for its folders…');
      let list = null;
      try { const r = await fetch(new URL('site-tree.php?path=' + encodeURIComponent(folder), location.href), { credentials: 'same-origin' }); if (r.ok && /json/.test(r.headers.get('content-type') || '')) list = await r.json(); } catch (err) { /* no lister here */ }
      if (list && Array.isArray(list.files)) {
        const root = u.origin + list.path;
        const read = async (p) => { try { const r = await fetch(root + p.split('/').map(encodeURIComponent).join('/'), { credentials: 'same-origin' }); return r.ok ? await r.text() : null; } catch (err) { return null; } };
        try { done2(name, await physical(name, root, list, read, true, say)); } catch (err) { say('Stopped: ' + err.message); }
        return;
      }
      // no folder list from this server: follow the links instead, and say so (this way the tree is only how a visitor finds the pages)
      const root = u.href.replace(/[^/]*$/, ''); const start = u.pathname.endsWith('/') ? '' : u.pathname.split('/').pop();
      const get = async (p) => { try { const r = await fetch(root + p, { credentials: 'same-origin' }); if (!r.ok || !/html|text/.test(r.headers.get('content-type') || '')) return null; return await r.text(); } catch (err) { return null; } }; get.root = root;
      get.raw = async (p) => { try { const r = await fetch(root + p, { credentials: 'same-origin' }); return r.ok ? await r.text() : null; } catch (err) { return null; } };
      try {
        const res = await crawl(start, get, null, say, true);
        if (![...res.pages.values()].some(Boolean)) return say('No index page found there.');
        const r = build(name, root, res); d.remove(); M().drawTree();
        M().toast(`The server gave no folder list, so “${name}” was mapped by following its links (how a visitor finds the pages, not where they live): ${r.pages} pages.`, 9000);
        M().open(r.bush); done && done(r);
      } catch (err) { say('Stopped: ' + err.message); }
    });
  }
  window.MCSite = { open, parse, codeView };
})();
