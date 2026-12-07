/* MCSite: bring in a website to see how it is built and plan changes to it.
   Starts at index.html and follows the links: the page that first links to another becomes its parent, so the tree is
   the site map as a visitor finds it. Every page is a note: its title, file, word count, headings, the links it has,
   an empty Plan checklist for the changes you want, then its text. Every link is also a connection (Graph / 3D show them).
     🧭 Orphans     pages in the folder that nothing links to
     ⚠ Broken links  links that point to pages that are not there
   From: a website folder on this computer (choose the folder), or a web address on this same server (e.g. /craft/ on .8).
   Other servers can't be read from a page (the browser forbids it); save that site to a folder first. */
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
  function open(box, done) {
    const d = document.createElement('div'); d.className = 'mcw';
    const here = location.origin + location.pathname.replace(/[^/]*\/[^/]*$/, '');
    d.innerHTML = `<h3>🗂 A website: see how it’s built, plan changes <button data-x="close" title="Close">×</button></h3>
      <p class="dim">Starts at <b>index.html</b> and follows its links: the site map as a visitor finds it, one note per page with an empty Plan checklist, every link a connection, plus pages nothing links to and links that go nowhere.</p>
      <div class="row"><button data-x="folder" class="pri" title="Pick the website’s folder on this computer (the one with index.html)">📁 A website folder…</button><span class="dim">or</span>
      <label>Address on this server <input class="url" value="${esc(here)}" title="A web address on this same server (other servers can’t be read from a page)"></label><button data-x="web">🌐 Read it</button></div>
      <label class="dim" title="Every script and style sheet a page loads becomes its own sheet inside that page: what it defines, and its text"><input type="checkbox" class="withf" checked> Also each file the pages use (.js, .css) as its own sheet</label>
      <div class="say dim"></div><input type="file" class="dir" webkitdirectory multiple hidden>`;
    box.prepend(d);
    const say = (t) => { d.querySelector('.say').textContent = t; };
    const finish = (name, root, res) => {
      if (![...res.pages.values()].some(Boolean)) return say('No index.html (or pages) found there.');
      const r = build(name, root, res); d.remove(); M().drawTree();
      M().toast(`${r.pages} pages${r.sheets ? ` and ${r.sheets} files` : ''} from “${name}”: ${r.links} links${r.orphans ? `, ${r.orphans} orphan${r.orphans === 1 ? '' : 's'}` : ''}${r.broken ? `, ${r.broken} broken link${r.broken === 1 ? '' : 's'}` : ''}. (Ctrl+Z takes it all out)`, 8000);
      M().open(r.bush); done && done(r);
    };
    d.querySelector('.dir').addEventListener('change', async (e) => {
      const files = [...e.target.files]; if (!files.length) return;
      const top = files[0].webkitRelativePath.split('/')[0]; const map = new Map();
      for (const f of files) map.set(f.webkitRelativePath.slice(top.length + 1), f);
      const start = map.has('index.html') ? 'index.html' : map.has('index.htm') ? 'index.htm' : [...map.keys()].find((p) => /(^|\/)index\.html?$/i.test(p));
      if (!start) return say('There is no index.html in that folder.');
      const root = 'https://site.invalid/';
      const get = async (p) => { const f = map.get(p); return f ? f.text() : null; }; get.root = root; get.dirIndex = true;
      try { finish(top, top + '/', await crawl(start, get, [...map.keys()], say, d.querySelector('.withf').checked)); } catch (err) { say('Stopped: ' + err.message); }
    });
    d.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
      if (x === 'close') return d.remove();
      if (x === 'folder') return d.querySelector('.dir').click();
      if (x === 'web') {
        let u; try { u = new URL(d.querySelector('.url').value.trim(), location.href); } catch (err) { return say('That isn’t a web address.'); }
        if (u.origin !== location.origin) return say(`Only this server (${location.origin}) can be read from here: the browser forbids reading other sites. Save that site to a folder and use 📁 instead.`);
        const root = u.href.replace(/[^/]*$/, ''); const start = u.pathname.endsWith('/') ? '' : u.pathname.split('/').pop();
        const get = async (p) => { try { const r = await fetch(root + p, { credentials: 'same-origin' }); if (!r.ok || !/html|text/.test(r.headers.get('content-type') || '')) return null; return await r.text(); } catch (err) { return null; } }; get.root = root;
        get.raw = async (p) => { try { const r = await fetch(root + p, { credentials: 'same-origin' }); return r.ok ? await r.text() : null; } catch (err) { return null; } };
        try { finish(u.pathname.replace(/\/$/, '').split('/').pop() || u.host, root, await crawl(start, get, null, say, d.querySelector('.withf').checked)); } catch (err) { say('Stopped: ' + err.message); }
      }
    });
  }
  window.MCSite = { open, parse };
})();
