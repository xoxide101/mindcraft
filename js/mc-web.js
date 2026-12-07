/* MCWeb: bring in information from the web, starting with Wikipedia (free, already organised by its editors).
   1. Look: type a category; its subcategories show with ticks (nothing is brought in yet)
   2. Bring in as
        Organised      a bush “🌐 Wikipedia: …”, a folder per subcategory, its articles inside
        Sorting test   the same folders with a few articles each as seeds; the rest go to 📥 Unsorted, the right answer kept
                       aside, so Score shows how often the sorter picks the folder Wikipedia’s editors chose
   Each article: its opening section as text, a link back to the page, and links to the other articles it names.
   Only the category and article names go to Wikipedia; nothing of yours is sent. */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const API = 'https://en.wikipedia.org/w/api.php';
  const TEST = 'mindcraft-sort-test';
  const answers = () => JSON.parse(localStorage.getItem(TEST) || '{}');
  const q = (o) => fetch(API + '?' + new URLSearchParams({ format: 'json', origin: '*', ...o })).then((r) => { if (!r.ok) throw new Error('Wikipedia said ' + r.status); return r.json(); });
  const clean = (t) => t.replace(/^Category:/, '');
  async function members(cat, type, limit) {
    const out = []; let cont = {};
    while (out.length < limit) {
      const d = await q({ action: 'query', list: 'categorymembers', cmtitle: 'Category:' + clean(cat), cmtype: type, cmlimit: String(Math.min(500, limit)), ...cont });
      out.push(...(d.query?.categorymembers || []).map((m) => m.title)); if (!d.continue) break; cont = d.continue;
    }
    return out.slice(0, limit);
  }
  async function extracts(titles, say) {
    const out = new Map();
    for (let i = 0; i < titles.length; i += 20) {
      const d = await q({ action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exlimit: '20', redirects: '1', titles: titles.slice(i, i + 20).join('|') });
      for (const p of Object.values(d.query?.pages || {})) if (p.extract) out.set(p.title, p.extract.slice(0, 3000));
      say(`Reading articles… ${Math.min(titles.length, i + 20)} / ${titles.length}`);
    }
    return out;
  }
  function open(box, done) {
    const d = document.createElement('div'); d.className = 'mcw';
    d.innerHTML = `<h3>🌐 From the web: Wikipedia <button data-x="close" title="Close">×</button></h3>
      <p class="dim">Wikipedia’s categories are a ready-made organised dataset: good for seeing how MindCraft sorts before you trust it with your own things. Only the category name goes to Wikipedia.</p>
      <div class="row"><label>Category <input class="cat" value="Fields of mathematics" title="A Wikipedia category name (without “Category:”)"></label><button data-x="look" class="pri" title="See its subcategories first: nothing is brought in yet">👁 Look</button></div>
      <div class="row ex">Try: ${['Fields of mathematics', 'Dog types', 'Branches of biology', 'Types of cheese', 'Herbs'].map((x) => `<a data-ex="${x}">${x}</a>`).join(' · ')}</div>
      <div class="look"></div><div class="say dim"></div>`;
    box.prepend(d);
    const say = (t) => { d.querySelector('.say').textContent = t; };
    d.addEventListener('click', async (e) => {
      const ex = e.target.closest('[data-ex]'); if (ex) { d.querySelector('.cat').value = ex.dataset.ex; return; }
      const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
      if (x === 'close') return d.remove();
      if (x === 'look') {
        const cat = d.querySelector('.cat').value.trim(); if (!cat) return; say('Looking…');
        try {
          const subs = (await members(cat, 'subcat', 60)).map(clean);
          if (!subs.length) { say('No subcategories there: try another name (as written on Wikipedia).'); return; }
          d.querySelector('.look').innerHTML = `<p><b>${subs.length}</b> subcategories of “${esc(cat)}”. Tick the ones to bring in (each becomes a folder):</p>
            <div class="subs">${subs.map((s, i) => `<label><input type="checkbox" ${i < 6 ? 'checked' : ''} data-sub="${esc(s)}"> ${esc(s)}</label>`).join('')}</div>
            <div class="row"><label title="How many articles from each subcategory">Articles each <input type="number" class="per" value="12" min="3" max="60"></label>
            <label title="Organised: everything in its folder. Sorting test: a few seeds per folder, the rest in Unsorted for the sorter to place, with the answers kept aside for the score"><select class="how"><option value="test" selected>as a sorting test</option><option value="org">organised, in folders</option></select></label>
            <label title="Seeds: articles left in each folder so the sorter knows what the folder is about">Seeds <input type="number" class="seeds" value="3" min="1" max="20"></label>
            <button data-x="bring" class="pri">⬇ Bring in</button></div>`;
          d.dataset.cat = cat; say('');
        } catch (err) { say('Could not reach Wikipedia: ' + err.message); }
      }
      if (x === 'bring') {
        const cat = d.dataset.cat; const subs = [...d.querySelectorAll('[data-sub]:checked')].map((c) => c.dataset.sub);
        const per = Math.max(3, Math.min(60, +d.querySelector('.per').value || 12)), how = d.querySelector('.how').value, seeds = Math.max(1, +d.querySelector('.seeds').value || 3);
        if (!subs.length) return say('Tick at least one subcategory.');
        try {
          const seen = new Set(), plan = [];
          for (const s of subs) { say(`Listing “${s}”…`); const pages = (await members(s, 'page', per * 2)).filter((t) => !/^(List|Lists|Outline|Glossary|Index|Timeline) of /i.test(t) && !seen.has(t)).slice(0, per); pages.forEach((t) => seen.add(t)); plan.push({ s, pages }); }
          const text = await extracts([...seen], say);
          // the bush and its folders
          const bush = S().newNote({ title: 'Wikipedia: ' + cat, tags: [{ name: 'bush', value: 'web' }, { name: 'mcIcon', value: '🌐' }, { name: 'source', value: 'wikipedia' }], html: `<p>Brought in from <a href="https://en.wikipedia.org/wiki/Category:${encodeURIComponent(cat.replace(/ /g, '_'))}">Wikipedia: Category ${esc(cat)}</a> on ${new Date().toLocaleDateString()}.</p>` });
          S().place(bush.id, 'root');
          const tray = how === 'test' ? window.MCSort.tray(true) : null; const ans = answers(); const byTitle = new Map(); let n = 0, toTray = 0;
          for (const { s, pages } of plan) {
            const f = S().newNote({ title: s, tags: [{ name: 'mcIcon', value: '📁' }] }); S().place(f.id, bush.id);
            const got = pages.filter((t) => text.has(t)); const shuffled = got.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
            shuffled.forEach((t, i) => {
              const body = text.get(t).split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('') + `<p><a href="https://en.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}">${esc(t)} on Wikipedia</a></p>`;
              const a = S().newNote({ title: t, html: body, tags: [{ name: 'source', value: 'wikipedia' }] }); byTitle.set(t.toLowerCase(), a.id); n++;
              if (tray && i >= seeds) { S().place(a.id, tray.id); ans[a.id] = f.id; toTray++; } else S().place(a.id, f.id);
            });
          }
          localStorage.setItem(TEST, JSON.stringify(ans));
          // links: an article that names another brought-in article links to it
          say('Linking articles that name each other…'); let links = 0;
          const titles = [...byTitle.keys()].filter((t) => t.length >= 5).map((t) => [t, new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s*\(.*\)$/, '') + '\\b', 'i')]);
          for (const [t, id] of byTitle) { const body = (S().notes.get(id).html || '').replace(/<[^>]+>/g, ' '); let k = 0; for (const [u, re] of titles) { if (u === t || k >= 8) continue; if (re.test(body)) { M().connect(id, byTitle.get(u), false, 'names'); links++; k++; } } }
          say(''); d.remove(); M().drawTree();
          M().toast(how === 'test' ? `${n} articles: ${n - toTray} as seeds in ${plan.length} folders, ${toTray} in Unsorted for the test; ${links} links. Score shows how well it sorts.` : `${n} articles in ${plan.length} folders, ${links} links between them.`, 8000);
          done && done();
        } catch (err) { say('Stopped: ' + err.message + ' (what came in so far stays; Ctrl+Z can take it out)'); }
      }
    });
  }
  // how well the sorter does on the test: its top pick against the folder Wikipedia's editors chose
  function score() {
    const ans = answers(); const tray = window.MCSort.tray(); let top = 0, near = 0, total = 0, done = 0, doneRight = 0;
    const inTray = new Set(tray ? S().kidsOf(tray.id).map((b) => b.note) : []);
    for (const [id, f] of Object.entries(ans)) {
      const n = S().notes.get(id); if (!n || n.trashed || !S().notes.get(f)) continue;
      if (inTray.has(id)) { total++; const s = MCSort.suggest(id); if (s[0] && s[0].id === f) top++; if (s.some((x) => x.id === f)) near++; }
      else { done++; if (S().placesOf(id).some((b) => b.parent === f && !b.pencil)) doneRight++; }
    }
    return { total, top, near, done, doneRight };
  }
  window.MCWeb = { open, score, answers };
})();
