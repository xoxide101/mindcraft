/* MindCraft Job Branch (window.MCJob): a job search kept as notes.
   The branch is a tree, each part a real note:
     💼 Job Branch ─ 📜 Job History · 🌱 Opportunities · 🎯 Pursuing prospects · ⛔ Passed · 🗂 Cards (🏢 Companies › 📍 locations, 🔎 Sources, 📄 Résumé versions, 👤 People)
   An opportunity is one note. Where it sits is its state: choosing Applied moves it to Pursuing, Close moves it to
   Passed, I took it moves it to Job History. Its facts are tags (jobTitle=…, payFrom=…, workType=… several times),
   what it points at are relations (company, location, source, resume, contact) to the card notes, and each pasted copy
   of the posting is a dated note inside it, so a later paste never overwrites what you saw when you applied.
   Everything stays plain Trilium data: tags, relations and notes. */
(function () {
  'use strict';
  const M = () => window.MindCraft, S = () => M().store;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toISOString().slice(0, 10);
  const stamp = () => { const d = new Date(); return d.toISOString().slice(0, 10) + ' ' + d.toTimeString().slice(0, 5); };

  // ---------------------------------------------------------------- tags and relations
  const tv = (n, k) => ((n.tags || []).find((t) => t.name === k) || {}).value || '';
  const tvs = (n, k) => (n.tags || []).filter((t) => t.name === k).map((t) => t.value);
  const has = (n, k) => (n.tags || []).some((t) => t.name === k);
  function setTag(n, k, v) { n.tags = (n.tags || []).filter((t) => t.name !== k); if (v !== '' && v != null) n.tags.push({ name: k, value: String(v) }); }
  function setTags(n, k, vals) { n.tags = (n.tags || []).filter((t) => t.name !== k); for (const v of vals) n.tags.push({ name: k, value: v }); }
  const rels = (n, k) => (n.relations || []).filter((r) => r.name === k).map((r) => r.to).filter((id) => S().notes.get(id) && !S().notes.get(id).trashed);
  function setRels(n, k, ids) { n.relations = (n.relations || []).filter((r) => r.name !== k); for (const id of ids) n.relations.push({ name: k, to: id }); }
  const save = (n) => S().saveNote(n);

  // the tags this card keeps: out of the chip row (the card shows them)
  const TAGS = new Set(['jobBranch', 'jobPart', 'jobCard', 'jobRef', 'jobSug', 'stage', 'jobTitle', 'jobId', 'payFrom', 'payTo', 'payPer', 'jobType', 'workType', 'travelHow', 'hybridDays',
    'postingUrl', 'dateFound', 'dateApplied', 'appliedHow', 'account', 'nextStep', 'followUp', 'rating', 'closedWhy', 'closedDate', 'startDate', 'postingCopy', 'interview', 'ivDate', 'ivKind', 'ivWho', 'ivHow', 'jobAutoTitle',
    'gigKind', 'gigStatus', 'gigPlatform', 'gigPay', 'gigRate', 'gigNeeds', 'gigStart', 'gigLog', 'lgDate', 'lgHours', 'lgEarned', 'lgCosts', 'lgMiles', 'lgNote',
    'namePrefix', 'nameFirst', 'nameMiddle', 'nameLast', 'nameSuffix', 'nickname', 'role', 'dept', 'birthday', 'phone', 'email', 'website', 'adrLabel', 'adrStreet', 'adrExtended', 'adrPobox', 'adrCity', 'adrRegion', 'adrPostcode', 'adrCountry', 'hours', 'industry', 'jobGroup', 'lookFor', 'resumeMap', 'resumeFrom', 'rsKind', 'rsFirm', 'rsRole', 'rsFrom', 'rsTo', 'rsPlace', 'rsYear']);

  // ---------------------------------------------------------------- the branch
  const PARTS = [
    ['history', '📜', 'Job History', 'Every job you have held, oldest to newest, with the details a résumé is built from'],
    ['resume', '🧾', 'Résumé', 'Your résumés as maps: each one brought in keeps its own copy, its parts laid out to build the next version from'],
    ['opportunities', '🌱', 'Opportunities', 'Jobs you found or saved: not applied yet'],
    ['pursuing', '🎯', 'Pursuing prospects', 'Jobs you applied to and are working on: interviews, follow-ups'],
    ['passed', '⛔', 'Passed', 'Closed without a job: you passed, they passed, no reply, posting pulled'],
    ['gigs', '💸', 'Gigs and hustles', 'Side work you do on your own terms: app work, freelance, odd jobs, selling. Each one logs what you put in and what it paid'],
    ['cards', '🗂', 'Cards', 'Companies, locations, sources, résumé versions and people the jobs point to'],
  ];
  const CARDS = [['companies', '🏢', 'Companies'], ['sources', '🔎', 'Sources'], ['resumes', '📄', 'Résumé versions'], ['people', '👤', 'People']];
  const REF = { company: ['companies', '🏢', 'company'], location: ['companies', '📍', 'location'], source: ['sources', '🔎', 'source'], resume: ['resumes', '📄', 'résumé version'], cover: ['resumes', '✉', 'cover letter'], contact: ['people', '👤', 'person'] };
  const live = () => [...S().notes.values()].filter((n) => !n.trashed);
  const part = (key) => live().find((n) => tv(n, 'jobPart') === key) || null;
  const branchNote = () => live().find((n) => has(n, 'jobBranch')) || null;

  function ensure() {
    let jb = branchNote();
    const s = S();
    if (!jb) {
      const me = M().myTree(); if (!me) { M().toast('Plant your tree first.'); return null; }
      jb = s.newNote({ title: 'Job Branch', tags: [{ name: 'jobBranch', value: '' }, { name: 'mcIcon', value: '💼' }], html: '<p>My job search: what I have done, what I am going after, and who with.</p>' });
      s.place(jb.id, me.id, 99999);
    }
    PARTS.forEach(([key, icon, title, about], i) => {
      if (part(key)) return;
      const n = s.newNote({ title, tags: [{ name: 'jobPart', value: key }, { name: 'mcIcon', value: icon }], html: `<p>${esc(about)}.</p>` });
      s.place(n.id, jb.id, { history: 0, resume: 5, opportunities: 10, pursuing: 20, passed: 30, gigs: 35, cards: 40 }[key] ?? i * 10);
    });
    const cards = part('cards');
    CARDS.forEach(([key, icon, title], i) => { if (part(key)) return; const n = s.newNote({ title, tags: [{ name: 'jobPart', value: key }, { name: 'mcIcon', value: icon }] }); s.place(n.id, cards.id, i * 10); });
    s.saveTree();
    return jb;
  }
  function open() { const jb = ensure(); if (jb) { M().refresh(); M().open(jb.id); } }

  function newOpportunity() {
    if (!ensure()) return;
    const opp = part('opportunities');
    const n = S().newNote({ title: 'New opportunity', tags: [{ name: 'jobCard', value: 'opportunity' }, { name: 'stage', value: 'found' }, { name: 'dateFound', value: today() }, { name: 'jobAutoTitle', value: '1' }, { name: 'mcIcon', value: '💼' }], html: '' });
    const b = S().place(n.id, opp.id, -Date.now() / 1000);   // newest first
    S().saveTree(); M().view('page'); M().openBranch(b.id);
    setTimeout(() => { const p = $('.jc [data-a=paste]'); p && p.focus(); }, 80);
    return n;
  }

  function newGig() {
    if (!ensure()) return;
    const n = S().newNote({ title: '', tags: [{ name: 'jobCard', value: 'gig' }, { name: 'gigStatus', value: 'active' }, { name: 'gigStart', value: today() }, { name: 'mcIcon', value: '💸' }], html: '' });
    const b = S().place(n.id, part('gigs').id, -Date.now() / 1000);
    S().saveTree(); M().view('page'); M().openBranch(b.id, { focusTitle: true });
    return n;
  }

  // where an opportunity sits is its state: move its branch inside the Job Branch
  // Inside Opportunities, Pursuing prospects and Passed, jobs sit in a folder for the job site (engine) they came from,
  // or for the company when it was the company's own site; the same folder shows up again in each part a job moves to.
  const GROUPED = ['opportunities', 'pursuing', 'passed'];
  const partIds = () => new Map(PARTS.map(([k]) => [(part(k) || {}).id, k]));
  function jobBranch(n) {   // the branch that holds this job inside the Job Branch (in a part, or in a group folder of a part)
    const ids = partIds();
    return S().placesOf(n.id).find((x) => ids.has(x.parent) || (S().notes.get(x.parent) && has(S().notes.get(x.parent), 'jobGroup'))) || null;
  }
  // up from a folder until a part: which part it is in
  function partAbove(id) { const ids = partIds(); for (let i = 0; i < 6 && id; i++) { if (ids.has(id)) return ids.get(id); const b = S().placesOf(id)[0]; id = b ? b.parent : ''; } return ''; }
  const partOf = (n) => { const b = jobBranch(n); return b ? partAbove(b.parent) : ''; };
  // the folders a job files under: the job board, then the company it is for (“via Indeed to that firm”);
  // no company level when the source is that company’s own (a careers page or a search at one company)
  function groupPath(n) {
    const src = rels(n, 'source')[0], co = rels(n, 'company')[0];
    if (src) return co && rels(S().notes.get(src), 'company')[0] !== co ? [src, co] : [src];
    return co ? [co] : [];
  }
  const groupFor = (n) => groupPath(n)[0] || '';
  function groupFolder(partNote, cardId) {
    const have = S().kidsOf(partNote.id).map((b) => S().notes.get(b.note)).find((x) => x && !x.trashed && tv(x, 'jobGroup') === cardId);
    if (have) return have;
    const card = S().notes.get(cardId);
    const g = S().newNote({ title: card.title || 'Untitled', tags: [{ name: 'jobGroup', value: cardId }, { name: 'mcIcon', value: tv(card, 'jobRef') === 'source' ? '🔎' : '🏢' }] });
    S().place(g.id, partNote.id, 99999); return g;
  }
  function dropEmpty(id) {   // a group folder with nothing left in it goes away, and its parent folder too if that empties
    const g = S().notes.get(id); if (!g || !has(g, 'jobGroup') || S().kidsOf(id).length) return;
    const up = (S().placesOf(id)[0] || {}).parent;
    for (const b of S().placesOf(id)) S().branches.delete(b.id);
    S().saveTree(); S().dropNote(id); if (up) dropEmpty(up);   // an empty folder holds nothing worth keeping: gone, not in Trash
  }
  function moveTo(n, key) {
    const to = part(key); if (!to) return;
    let dest = to; if (GROUPED.includes(key)) for (const g of groupPath(n)) dest = groupFolder(dest, g);
    const b = jobBranch(n); const was = b && b.parent;
    if (b) { if (b.parent === dest.id) return; b.parent = dest.id; b.pos = -Date.now() / 1000; } else S().place(n.id, dest.id, -Date.now() / 1000);
    S().saveTree(); if (was) dropEmpty(was); M().drawTree();
  }
  const regroup = (n) => { const k = partOf(n); if (k) moveTo(n, k); };

  // ---------------------------------------------------------------- reading a pasted posting
  // Only what the wording makes plain; anything found is a suggestion (marked) until you touch it.
  function readPosting(text) {
    const out = {}; const t = text.replace(/\r/g, ''); const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
    const line = (re) => { for (const l of lines) { const m = l.match(re); if (m && m[1] && m[1].trim().length < 120) return m[1].trim(); } return ''; };
    out.jobTitle = line(/^(?:job\s*title|position(?:\s*title)?|title|role)\s*[:\-–]\s*(.+)$/i) || (lines[0] && lines[0].length < 90 ? lines[0] : '');
    out.company = line(/^(?:company|employer|organi[sz]ation|hiring\s*company)\s*[:\-–]\s*(.+)$/i);
    out.location = line(/^(?:job\s*)?locations?\s*[:\-–]\s*(.+)$/i);
    const id = t.match(/\b(?:job|req(?:uisition)?|posting|position|reference|ref|vacancy)\s*(?:id|#|no\.?|number|code)\s*[:#]?\s*([A-Z0-9][A-Z0-9\-_.]{2,30})/i);
    if (id) out.jobId = id[1];
    const num = (s, k) => { let v = parseFloat(String(s).replace(/,/g, '')); if (k) v *= 1000; return String(Math.round(v * 100) / 100); };
    const pay = t.match(/\$\s?([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:-|–|—|to)\s*\$?\s?([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/|per\s+|an?\s+|USD\s*)?\s*(hour|hr|year|yr|annum|annually|week|month|hourly)?/i)
      || t.match(/\$\s?([\d,]+(?:\.\d+)?)\s*(k)?()\s*()()\s*(?:\/|per\s+|an?\s+)\s*(hour|hr|year|yr|annum|week|month)/i);
    if (pay) {
      out.payFrom = num(pay[1], pay[2]); if (pay[3]) out.payTo = num(pay[3], pay[4] || pay[2]);
      const per = (pay[5] || pay[6] || '').toLowerCase();
      out.payPer = /hour|hr/.test(per) ? 'hour' : /week/.test(per) ? 'week' : /month/.test(per) ? 'month' : /year|yr|annum|annual/.test(per) ? 'year' : (+out.payFrom > 1000 ? 'year' : +out.payFrom ? 'hour' : '');
    }
    out.jobType = /\bpart[\s-]?time\b/i.test(t) ? 'part-time' : /\bfull[\s-]?time\b/i.test(t) ? 'full-time' : /\bcontract(or)?\b/i.test(t) ? 'contract' : /\btemp(orary)?\b/i.test(t) ? 'temporary' : /\bseasonal\b/i.test(t) ? 'seasonal' : '';
    const wt = [];
    if (/\b(on[\s-]?site|in[\s-]?person|in the office|in-office)\b/i.test(t)) wt.push('in-person');
    if (/\bhybrid\b/i.test(t)) wt.push('hybrid');
    if (/\bremote\b|work from home|\bwfh\b|telecommut/i.test(t)) wt.push(/call cent(er|re)|phone|inbound|outbound|calls\b/i.test(t) ? 'remote-phone' : 'remote-computer');
    if (/\btravel\b/i.test(t) && !/no travel/i.test(t)) wt.push('travel');
    out.workType = wt;
    out.contact = line(/^(?:contact(?:\s*person|\s*name)?|recruiter|hiring\s*manager|posted\s*by|reach\s*out\s*to|questions\??\s*contact)\s*[:\-–]\s*(.+)$/i).replace(/\s*[(<,|].*$/, '').replace(/\s+(at|@)\s+\S+$/, '').trim();
    if (out.contact && (/@|\d{3}/.test(out.contact) || out.contact.split(/\s+/).length > 5)) out.contact = '';
    out.emails = [...new Set((t.match(/[\w.+-]+@[\w-]+\.[\w.-]+\w/g) || []).map((e) => e.toLowerCase()))];
    out.phones = [...new Set((t.match(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g) || []).map((p) => p.trim()))];
    return out;
  }
  // job sites (engines) known by their address; any other address is taken as the company's own site
  const ENGINES = [[/indeed\./, 'Indeed'], [/linkedin\./, 'LinkedIn'], [/ziprecruiter\./, 'ZipRecruiter'], [/glassdoor\./, 'Glassdoor'], [/monster\./, 'Monster'], [/careerbuilder\./, 'CareerBuilder'],
    [/simplyhired\./, 'SimplyHired'], [/usajobs\./, 'USAJOBS'], [/craigslist\./, 'Craigslist'], [/snagajob\./, 'Snagajob'], [/dice\.com/, 'Dice'], [/flexjobs\./, 'FlexJobs'], [/upwork\./, 'Upwork'], [/handshake|joinhandshake/, 'Handshake'], [/google\.com\/.*jobs|jobs\.google/, 'Google Jobs'], [/illinoisjoblink|joblink|jobbank|\.gov\//, 'State job bank']];
  function engineOf(url, text) {
    let host = ''; try { host = new URL(url).hostname + new URL(url).pathname; } catch (e) { /* no address */ }
    for (const [re, name] of ENGINES) if (host && re.test(host)) return name;
    const m = String(text || '').match(/\b(?:via|on|from|posted on|apply on)\s+(Indeed|LinkedIn|ZipRecruiter|Glassdoor|Monster|CareerBuilder|SimplyHired|USAJOBS|Craigslist|Snagajob|Dice|FlexJobs|Upwork|Handshake)\b/i);
    return m ? ENGINES.map((e) => e[1]).find((n) => n.toLowerCase() === m[1].toLowerCase()) : '';
  }
  // a source card whose page has the same address (a careers page or a saved search); several there: the one whose
  // “looking for” words best match the posting
  function sourceByUrl(url, text, n) {
    let o = ''; try { o = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
    const comp = rels(n, 'company')[0];
    const cands = refsOf('source').filter((c) => pairs(c, 'website').some(([, v]) => { try { return new URL(v).hostname.replace(/^www\./, '') === o; } catch (e) { return false; } }) || (comp && rels(c, 'company')[0] === comp && tv(c, 'lookFor')));
    if (!cands.length) return '';
    const low = String(text || '').toLowerCase();
    const score = (c) => tv(c, 'lookFor').toLowerCase().split(/[,;]+/).map((w) => w.trim()).filter(Boolean).reduce((a, w) => a + (low.includes(w) ? 1 : 0), 0);
    return cands.sort((a, b) => score(b) - score(a))[0].id;
  }
  // find a card by name, or make it: what a posting names becomes a card right away (you can fix it after)
  function cardFor(rel, name, n) {
    const want = REF[rel][2]; const low = name.trim().toLowerCase();
    let x = live().find((c) => tv(c, 'jobRef') === want && (c.title || '').trim().toLowerCase() === low && (rel !== 'location' || !rels(n, 'company')[0] || parentOf(c) === rels(n, 'company')[0]));
    return x ? [x.id, false] : [makeRef(rel, name.trim(), n), true];
  }
  function addVals(card, k, vals, label) { const have = new Set(pairs(card, k).map(([, v]) => v.toLowerCase())); let added = 0; for (const v of vals) if (!have.has(v.toLowerCase())) { card.tags.push({ name: k, value: `${label}|${v}` }); added++; } if (added) save(card); return added; }

  // ---------------------------------------------------------------- the card
  const STAGES = [['found', 'Found', 'You found it: nothing done yet'], ['saved', 'Saved', 'Worth a closer look'], ['applied', 'Applied', 'You sent your application (moves it to Pursuing prospects)'], ['interviewing', 'Interviewing', 'At least one interview set or done'], ['offer', 'Offer', 'They made you an offer']];
  const WORK = [['in-person', '🏢 In person', 'You work at their site'], ['remote-phone', '📞 Remote, phone', 'From home, on the phone: call centre, support, sales'], ['remote-computer', '💻 Remote, computer', 'From home, on a computer'], ['travel', '🚗 Travel', 'The job means going places: how much, how far'], ['hybrid', '🔀 Hybrid', 'Some days at their site, some at home']];
  const HOW = ['online form', 'email', 'in person', 'phone', 'agency / recruiter', 'referral', 'job fair', 'other'];
  const WHY = [['I passed', 'You decided not to go on'], ['They passed', 'They said no'], ['No reply', 'You never heard back'], ['Posting pulled', 'The job was taken down or filled']];
  const PER = [['hour', 'an hour'], ['week', 'a week'], ['month', 'a month'], ['year', 'a year']];
  const TYPES = [['full-time', 'Full-time'], ['part-time', 'Part-time'], ['contract', 'Contract'], ['temporary', 'Temporary'], ['seasonal', 'Seasonal']];

  let host = null, curId = null;
  const sug = (n, k) => tvs(n, 'jobSug').includes(k);
  const sugCls = (n, k) => (sug(n, k) ? ' sug' : '');
  function confirm(n, k) { if (sug(n, k)) setTags(n, 'jobSug', tvs(n, 'jobSug').filter((x) => x !== k)); }
  const opts = (list, val, blank) => (blank ? `<option value="">${blank}</option>` : '') + list.map(([v, l]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(l)}</option>`).join('');

  function field(n, k, label, tip, type = 'text', extra = '') {
    return `<label class="jc-f${sugCls(n, k)}" title="${esc(tip)}${sug(n, k) ? ' (found in the posting: check it)' : ''}"><span>${label}</span><input type="${type}" data-t="${k}" value="${esc(tv(n, k))}" ${extra}></label>`;
  }
  function picker(n, rel, label, tip, multi) {
    const ids = rels(n, rel); const [, icon] = REF[rel];
    const chips = ids.map((id) => `<span class="jc-chip" title="Open ${esc(M().titleOf(id))}"><a data-open="${id}">${icon} ${esc(M().titleOf(id))}</a><button data-unrel="${rel}" data-id="${id}" title="Take this link off (the card itself stays)">×</button></span>`).join('');
    const pend = (rel === 'company' || rel === 'location') && sug(n, rel) && !ids.length ? ((pending[n.id] || {})[rel] || '') : '';
    return `<div class="jc-f jc-pick${pend || sug(n, rel) ? ' sug' : ''}" title="${esc(tip)}${sug(n, rel) ? ' (read from the posting: check it)' : ''}"><span>${label}</span><div class="jc-pickbox">${chips}${multi || !ids.length ? `<input data-rel="${rel}" placeholder="${multi && ids.length ? '＋ another' : 'type to find or add…'}" value="${esc(pend)}" autocomplete="off">` : ''}</div></div>`;
  }
  const pending = {};   // names read from a posting, waiting in their box until you pick or add the card

  function draw(n, el) {
    host = el; curId = n.id;
    if (tv(n, 'jobPart')) return drawPart(n, el);
    if (has(n, 'jobGroup')) return drawGroup(n, el);
    if (['person', 'company', 'location', 'source'].includes(tv(n, 'jobRef'))) return drawSheet(n, el);
    if (tv(n, 'jobCard') === 'gig') return drawGig(n, el);
    if (tv(n, 'jobCard') !== 'opportunity') { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const where = partOf(n); const st = tv(n, 'stage') || 'found';
    const copies = S().kidsOf(n.id).map((b) => S().notes.get(b.note)).filter((x) => x && has(x, 'postingCopy')).sort((a, b) => tv(b, 'postingCopy').localeCompare(tv(a, 'postingCopy')));
    const ivs = S().kidsOf(n.id).map((b) => S().notes.get(b.note)).filter((x) => x && has(x, 'interview')).sort((a, b) => tv(a, 'ivDate').localeCompare(tv(b, 'ivDate')));
    const wt = tvs(n, 'workType'); const rating = +tv(n, 'rating') || 0;
    const closed = where === 'passed', took = where === 'history';
    el.innerHTML = `<div class="jc">
      <div class="jc-stage" role="group" aria-label="Where this job stands">
        ${closed ? `<span class="jc-state" title="Closed: ${esc(tv(n, 'closedWhy'))} on ${esc(tv(n, 'closedDate'))}">⛔ Passed · ${esc(tv(n, 'closedWhy'))} · ${esc(tv(n, 'closedDate'))}</span><button class="jc-b" data-a="reopen" title="Open it again: back to Pursuing prospects">↩ Reopen</button>`
        : took ? `<span class="jc-state" title="You took this job: it is in Job History">✅ Taken · started ${esc(tv(n, 'startDate'))}</span><button class="jc-b" data-a="reopen" title="Not taken after all: back to Pursuing prospects">↩ Undo</button>`
        : STAGES.map(([v, l, t]) => `<button class="jc-st${v === st ? ' on' : ''}" data-stage="${v}" title="${esc(t)}">${l}</button>`).join('<span class="jc-arrow">›</span>') +
          `<span class="mc-grow"></span><button class="jc-b" data-a="close" title="Close it: it moves to Passed with the reason">⛔ Close…</button><button class="jc-b jc-took" data-a="took" title="You took the job: it moves up to Job History">✅ I took it</button>`}
      </div>

      <section class="jc-s"><h4 title="The job ad as it was when you saw it: postings change or disappear">📋 Posting</h4>
        <div class="jc-row">
          <button class="mc-btn mc-primary" data-a="paste" title="Paste the whole job ad: a dated copy is kept, and the fields below are filled from it where the wording is plain">📋 Paste the posting…</button>
          ${field(n, 'postingUrl', 'Link', 'Where the posting is on the web (the copy below is what counts: links stop working)', 'url', 'placeholder="https://…"')}
          ${tv(n, 'postingUrl') ? `<a class="jc-b" href="${esc(tv(n, 'postingUrl'))}" target="_blank" rel="noopener" title="Open the live posting in a new tab">↗</a>` : ''}
        </div>
        ${copies.length ? `<details class="jc-copy"${copies.length ? '' : ''}><summary title="The newest copy you pasted; older ones are kept below it">Copy of ${esc(tv(copies[0], 'postingCopy'))}${copies.length > 1 ? ` · ${copies.length - 1} older` : ''}</summary>
          <div class="jc-copybody">${copies[0].html || ''}</div>
          ${copies.length > 1 ? `<div class="jc-older">Older copies: ${copies.slice(1).map((c) => `<a data-open="${c.id}" title="Open this copy">${esc(tv(c, 'postingCopy'))}</a>`).join(' · ')}</div>` : ''}</details>` : '<div class="jc-hint">No copy yet. Paste the posting so you keep what it said today.</div>'}
      </section>

      <section class="jc-s"><h4>💼 The job</h4>
        <div class="jc-grid">
          ${field(n, 'jobTitle', 'Job title', 'The title as the posting gives it')}
          ${picker(n, 'company', 'Company', 'The company card: one per company, shared by all its jobs and contacts')}
          ${picker(n, 'location', 'Location(s)', 'Where the work is: one card per place (address, phones, emails, hours), kept under its company', true)}
          ${field(n, 'jobId', 'Job ID', 'The posting’s own number: job ID, requisition or reference')}
          <div class="jc-f${sugCls(n, 'payFrom')}" title="Pay as posted: from–to and per what${sug(n, 'payFrom') ? ' (found in the posting: check it)' : ''}"><span>Pay</span><div class="jc-pay">$<input type="number" step="0.01" data-t="payFrom" value="${esc(tv(n, 'payFrom'))}" title="Lowest pay posted">–<input type="number" step="0.01" data-t="payTo" value="${esc(tv(n, 'payTo'))}" title="Highest pay posted (blank if only one number)"><select data-t="payPer" title="Per hour, week, month or year">${opts(PER, tv(n, 'payPer'), 'per…')}</select></div></div>
          <label class="jc-f${sugCls(n, 'jobType')}" title="Full-time, part-time, contract…${sug(n, 'jobType') ? ' (found in the posting: check it)' : ''}"><span>Hours</span><select data-t="jobType">${opts(TYPES, tv(n, 'jobType'), '—')}</select></label>
        </div>
        <div class="jc-f jc-wide${sugCls(n, 'workType')}" title="Tick all that fit: a job can be several${sug(n, 'workType') ? ' (found in the posting: check it)' : ''}"><span>Work type</span><div class="jc-ticks">
          ${WORK.map(([v, l, t]) => `<label title="${esc(t)}"><input type="checkbox" data-multi="workType" value="${v}"${wt.includes(v) ? ' checked' : ''}> ${l}</label>`).join('')}
        </div></div>
        <div class="jc-grid">
          ${wt.includes('travel') ? field(n, 'travelHow', 'Travel', 'How much and how far: % of time, area, own car, mileage paid?') : ''}
          ${wt.includes('hybrid') ? field(n, 'hybridDays', 'Days on site', 'How many days a week at their site', 'number', 'min="0" max="7"') : ''}
          ${picker(n, 'source', 'Found on', 'Where you saw it: job site, agency, career page, a person who told you. The same job can be on several.', true)}
          ${field(n, 'dateFound', 'Date found', 'When you first saw it', 'date')}
        </div>
      </section>

      <section class="jc-s"><h4 title="What you sent, how and when">📨 Applied</h4>
        <div class="jc-grid">
          ${field(n, 'dateApplied', 'Date applied', 'The day you sent it (the weekly work-search log is made from these dates)', 'date')}
          <label class="jc-f" title="How you sent it"><span>How</span><select data-t="appliedHow">${opts(HOW.map((h) => [h, h[0].toUpperCase() + h.slice(1)]), tv(n, 'appliedHow'), '—')}</select></label>
          ${field(n, 'account', 'Account used', 'The site account or email you applied with: the name only. Passwords belong in your password manager, never here.')}
          ${picker(n, 'resume', 'Résumé sent', 'The frozen résumé version they got, so you can see exactly what they read')}
          ${picker(n, 'cover', 'Cover letter', 'The cover letter you sent, if any')}
          ${field(n, 'nextStep', 'Next step', 'What happens next, and who moves: “they call by Friday”, “I send references”')}
          ${field(n, 'followUp', 'Follow up on', 'The day to check in if you have not heard', 'date')}
        </div>
      </section>

      <section class="jc-s"><h4 title="Each round: when, who, how, how it went">🗣 Interviews</h4>
        ${ivs.length ? `<table class="jc-iv"><thead><tr><th title="The day of the interview">Date</th><th title="Phone, video or in person">How</th><th title="Who you talked to">Who</th><th title="What they asked and how it went">How it went</th><th></th></tr></thead><tbody>
          ${ivs.map((iv) => `<tr data-iv="${iv.id}"><td><input type="date" data-ivt="ivDate" value="${esc(tv(iv, 'ivDate'))}"></td><td><select data-ivt="ivKind">${opts([['phone', '📞 Phone'], ['video', '🎥 Video'], ['in person', '🏢 In person']], tv(iv, 'ivKind'), '—')}</select></td><td><input data-ivt="ivWho" value="${esc(tv(iv, 'ivWho'))}" placeholder="name, role"></td><td><input data-ivt="ivHow" value="${esc(tv(iv, 'ivHow'))}" placeholder="questions, feel, next"></td><td><a data-open="${iv.id}" title="Open this interview as a page, for longer notes">📝</a></td></tr>`).join('')}
        </tbody></table>` : ''}
        <button class="jc-b" data-a="iv" title="Add a round: phone screen, video, in person">＋ Interview</button>
      </section>

      <section class="jc-s"><h4>👤 People and how you feel</h4>
        <div class="jc-grid">
          ${picker(n, 'contact', 'Contacts', 'Recruiter, hiring manager, the person at the desk: one card per person', true)}
          <div class="jc-f" title="How much you want this job, 1 to 5"><span>Interest</span><div class="jc-stars">${[1, 2, 3, 4, 5].map((i) => `<button data-rate="${i}" class="${i <= rating ? 'on' : ''}" title="${i} of 5">★</button>`).join('')}</div></div>
        </div>
        <div class="jc-hint">Your own notes on this job go in the page below.</div>
      </section>
    </div>`;
  }

  // every job under a folder, with the folders it sits in on the way down
  function jobsUnder(n, path = []) {
    const out = [];
    for (const b of S().kidsOf(n.id)) { const x = S().notes.get(b.note); if (!x || x.trashed) continue;
      if (tv(x, 'jobCard') === 'opportunity') out.push([x, path]); else if (has(x, 'jobGroup')) out.push(...jobsUnder(x, [...path, x])); }
    return out;
  }
  function drawGroup(n, el) {   // a job-site or company folder inside a part: the jobs in it, and a way to its card
    const card = S().notes.get(tv(n, 'jobGroup')); if (card && card.title && n.title !== card.title) { n.title = card.title; save(n); }
    const pk = partAbove(n.id);
    const all = jobsUnder(n); const jobs = all.map(([x]) => x);
    el.hidden = false;
    el.innerHTML = `<div class="jc jc-list"><div class="jc-row">${card ? `<a class="jc-b" data-open="${card.id}" title="Open the ${esc(tv(card, 'jobRef'))} card: phones, emails, everyone and every job there">${tv(card, 'jobRef') === 'source' ? '🔎' : '🏢'} ${esc(card.title)} card</a>` : ''}<span class="jc-hint">${jobs.length} job${jobs.length === 1 ? '' : 's'} from here in ${esc((PARTS.find(([k]) => k === pk) || [, , ''])[2])}</span></div>
      ${jobs.length ? `<table class="jc-tab"><thead><tr><th title="The company folder inside this one">For</th><th>Job</th><th>Stage</th><th>Date</th></tr></thead><tbody>${all.map(([x, gs]) => `<tr><td>${gs.map((g) => `<a data-open="${g.id}">${esc(g.title)}</a>`).join(' › ')}</td><td><a data-open="${x.id}">${esc(tv(x, 'jobTitle') || x.title)}</a></td><td>${esc(pk === 'passed' ? tv(x, 'closedWhy') : (STAGES.find(([v]) => v === tv(x, 'stage')) || [, ''])[1])}</td><td>${esc(tv(x, 'closedDate') || tv(x, 'followUp') || tv(x, 'dateApplied') || tv(x, 'dateFound'))}</td></tr>`).join('')}</tbody></table>` : ''}</div>`;
  }
  function drawPart(n, el) {
    const key = tv(n, 'jobPart');
    const kids = S().kidsOf(n.id).map((b) => S().notes.get(b.note)).filter((x) => x && !x.trashed);
    if (key === 'gigs') return drawGigs(n, el, kids);
    if (key === 'resume') return drawResumes(n, el, kids);
    if (['people', 'companies', 'sources'].includes(key)) return drawSheetList(n, el, key);
    if (!['opportunities', 'pursuing', 'passed', 'history'].includes(key)) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    // tidy: a job that knows its job site or company goes into that folder
    const jobs = jobsUnder(n);
    if (GROUPED.includes(key)) for (const [x] of jobs) moveTo(x, key);
    const jobs2 = jobsUnder(n);
    const comp = (x) => rels(x, 'company').map((id) => M().titleOf(id)).join(', ');
    const row = ([x, gs]) => `<tr><td>${gs.map((g) => `<a data-open="${g.id}" title="Open this folder">${esc(g.title)}</a>`).join(' › ')}</td><td><a data-open="${x.id}" title="Open this job">${esc(tv(x, 'jobTitle') || x.title || 'Untitled')}</a></td><td>${esc(comp(x))}</td><td>${esc(key === 'passed' ? tv(x, 'closedWhy') : key === 'history' ? tv(x, 'startDate') : (STAGES.find(([v]) => v === tv(x, 'stage')) || [, ''])[1])}</td><td>${esc(key === 'passed' ? tv(x, 'closedDate') : tv(x, 'followUp') || tv(x, 'dateApplied') || tv(x, 'dateFound'))}</td></tr>`;
    const head = ['Job site / company', ...(key === 'passed' ? ['Job', 'Company', 'Why', 'Closed'] : key === 'history' ? ['Job', 'Company', 'Started', ''] : ['Job', 'Company', 'Stage', key === 'pursuing' ? 'Follow up / applied' : 'Found'])];
    el.innerHTML = `<div class="jc jc-list">
      <div class="jc-row">${key === 'opportunities' || key === 'pursuing' ? '<button class="mc-btn mc-primary" data-a="new" title="Start a card for a job you found: paste the posting, fill the rest as you go">＋ New opportunity</button>' : ''}<span class="jc-hint">${jobs2.length} job${jobs2.length === 1 ? '' : 's'} here</span></div>
      ${jobs2.length ? `<table class="jc-tab"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${jobs2.map(row).join('')}</tbody></table>` : ''}
    </div>`;
  }

  // ---------------------------------------------------------------- gigs and hustles: ongoing, so a log instead of stages
  const GKIND = [['app', 'App work (delivery, rides, tasks)'], ['freelance', 'Freelance / clients'], ['odd jobs', 'Odd jobs / handy work'], ['selling', 'Selling / reselling'], ['renting', 'Renting things out'], ['other', 'Other']];
  const GPAY = [['per job', 'per job'], ['per hour', 'per hour'], ['per sale', 'per sale'], ['per day', 'per day'], ['varies', 'varies']];
  const GSTAT = [['active', '▶ Active', 'You are doing it now'], ['paused', '⏸ Paused', 'On hold: you may pick it back up'], ['stopped', '⏹ Stopped', 'Done with it (kept for the record and your résumé)']];
  const logsOf = (n) => S().kidsOf(n.id).map((b) => S().notes.get(b.note)).filter((x) => x && !x.trashed && has(x, 'gigLog')).sort((a, b) => tv(b, 'lgDate').localeCompare(tv(a, 'lgDate')));
  const money = (v) => (Math.round(v * 100) / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
  function sums(logs, from) {
    const t = { hours: 0, earned: 0, costs: 0, miles: 0, days: 0 };
    for (const l of logs) { if (from && tv(l, 'lgDate') < from) continue; t.hours += +tv(l, 'lgHours') || 0; t.earned += +tv(l, 'lgEarned') || 0; t.costs += +tv(l, 'lgCosts') || 0; t.miles += +tv(l, 'lgMiles') || 0; t.days++; }
    t.net = t.earned - t.costs; t.perHour = t.hours ? t.net / t.hours : 0; return t;
  }
  function weekStart() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); }
  const monthStart = () => today().slice(0, 8) + '01', yearStart = () => today().slice(0, 5) + '01-01';
  function sumsHtml(logs) {
    const col = (label, t, tip) => `<div class="jc-sum" title="${esc(tip)}"><b>${label}</b><span>${money(t.net)} net</span><i>${money(t.earned)} in · ${money(t.costs)} costs</i><i>${t.hours ? t.hours + ' h · ' + money(t.perHour) + '/h' : t.days + ' day' + (t.days === 1 ? '' : 's')}${t.miles ? ' · ' + t.miles + ' mi' : ''}</i></div>`;
    return col('This week', sums(logs, weekStart()), 'Since Monday') + col('This month', sums(logs, monthStart()), 'Since the 1st') + col('This year', sums(logs, yearStart()), 'Since January 1st (handy at tax time)') + col('All of it', sums(logs), 'Everything you logged');
  }
  function drawGig(n, el) {
    el.hidden = false;
    const logs = logsOf(n); const st = tv(n, 'gigStatus') || 'active';
    el.innerHTML = `<div class="jc">
      <div class="jc-stage" role="group" aria-label="Is this gig going">${GSTAT.map(([v, l, t]) => `<button class="jc-st${v === st ? ' on' : ''}" data-gst="${v}" title="${esc(t)}">${l}</button>`).join('')}</div>
      <section class="jc-s"><h4>💸 The gig</h4><div class="jc-grid">
        <label class="jc-f" title="What kind of side work this is"><span>Kind</span><select data-t="gigKind">${opts(GKIND, tv(n, 'gigKind'), '—')}</select></label>
        ${field(n, 'gigPlatform', 'Platform / where', 'The app, site or place it runs through: DoorDash, Etsy, Craigslist, word of mouth…')}
        ${field(n, 'gigRate', 'Usual rate', 'What it usually pays, in your words: “$15 a lawn”, “$25/h”', 'text')}
        <label class="jc-f" title="How the money comes in"><span>Paid</span><select data-t="gigPay">${opts(GPAY, tv(n, 'gigPay'), '—')}</select></label>
        ${field(n, 'account', 'Account used', 'The account or email you use for it: the name only. Passwords belong in your password manager, never here.')}
        ${field(n, 'gigNeeds', 'What it needs', 'Car, tools, phone, insurance, a licence…')}
        ${field(n, 'gigStart', 'Started', 'When you began: it also goes in your work history', 'date')}
        ${picker(n, 'contact', 'Clients / people', 'Regular customers or the people who send you work: one card per person', true)}
      </div></section>
      <section class="jc-s"><h4 title="What it paid, against what it cost you">📊 Totals</h4>
        <div class="jc-sums">${sumsHtml(logs)}</div>
      </section>
      <section class="jc-s"><h4 title="One line per day or job: what you put in, what came out">🗓 Log</h4>
        <button class="jc-b" data-a="log" title="Add a line for today">＋ Add a day</button>
        ${logs.length ? `<table class="jc-iv jc-log"><thead><tr><th title="The day">Date</th><th title="Hours you worked">Hours</th><th title="What you were paid, tips included">Earned $</th><th title="What it cost you: gas, fees, supplies">Costs $</th><th title="Miles driven for it (keep these: they can lower your taxes)">Miles</th><th title="Anything worth remembering">Note</th></tr></thead><tbody>
          ${logs.map((l) => `<tr data-lg="${l.id}"><td><input type="date" data-lgt="lgDate" value="${esc(tv(l, 'lgDate'))}"></td><td><input type="number" step="0.25" min="0" data-lgt="lgHours" value="${esc(tv(l, 'lgHours'))}"></td><td><input type="number" step="0.01" min="0" data-lgt="lgEarned" value="${esc(tv(l, 'lgEarned'))}"></td><td><input type="number" step="0.01" min="0" data-lgt="lgCosts" value="${esc(tv(l, 'lgCosts'))}"></td><td><input type="number" step="0.1" min="0" data-lgt="lgMiles" value="${esc(tv(l, 'lgMiles'))}"></td><td><input data-lgt="lgNote" value="${esc(tv(l, 'lgNote'))}"></td></tr>`).join('')}
        </tbody></table>` : '<div class="jc-hint">No days logged yet.</div>'}
      </section>
      <div class="jc-hint">Your own notes on this gig go in the page below.</div>
    </div>`;
  }
  function drawGigs(n, el, kids) {
    el.hidden = false;
    const gigs = kids.filter((x) => tv(x, 'jobCard') === 'gig');
    const ms = monthStart(), ys = yearStart();
    const all = { m: 0, y: 0 };
    const rows = gigs.map((g) => { const l = logsOf(g); const m = sums(l, ms), y = sums(l, ys); all.m += m.net; all.y += y.net;
      return `<tr><td><a data-open="${g.id}" title="Open this gig">${esc(g.title || 'Untitled')}</a></td><td>${esc((GSTAT.find(([v]) => v === (tv(g, 'gigStatus') || 'active')) || [, ''])[1])}</td><td>${esc(tv(g, 'gigPlatform'))}</td><td>${money(m.net)}</td><td>${money(y.net)}</td></tr>`; }).join('');
    el.innerHTML = `<div class="jc jc-list">
      <div class="jc-row"><button class="mc-btn mc-primary" data-a="newgig" title="Start a card for a side gig: what it is, where, what it pays; then log your days">＋ New gig</button><span class="jc-hint">${gigs.length} gig${gigs.length === 1 ? '' : 's'} · ${money(all.m)} net this month · ${money(all.y)} this year</span></div>
      ${gigs.length ? `<table class="jc-tab"><thead><tr><th>Gig</th><th>Status</th><th>Where</th><th title="Earned minus costs since the 1st">This month</th><th title="Earned minus costs since January 1st">This year</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
    </div>`;
  }

  // ---------------------------------------------------------------- contact sheets: the same fields as ContactsCraft (vCard)
  // name parts, organisation, role, labelled phones / emails / websites, one address; each card stays in its own section:
  // people in People, companies in Companies with their locations inside them, sources in Sources
  const PHONE_L = ['work', 'mobile', 'main', 'HR', 'home', 'fax', 'other'], EMAIL_L = ['work', 'HR', 'recruiter', 'general', 'home', 'other'], WEB_L = ['website', 'careers', 'profile', 'other'];
  const pairs = (n, k) => tvs(n, k).map((v) => { const i = v.indexOf('|'); return i < 0 ? ['', v] : [v.slice(0, i), v.slice(i + 1)]; });
  function rows(n, k, title, labels, type, tip) {
    const list = pairs(n, k);
    return `<div class="jc-f jc-wide jc-multi" title="${esc(tip)}"><span>${title}</span><div class="jc-mrows">
      ${list.map(([l, v], i) => `<div class="jc-mrow" data-mk="${k}" data-i="${i}"><select class="ml" title="What kind">${labels.map((x) => `<option${x === l ? ' selected' : ''}>${esc(x)}</option>`).join('')}${l && !labels.includes(l) ? `<option selected>${esc(l)}</option>` : ''}</select><input class="mv" type="${type}" value="${esc(v)}"><button class="jc-mini" data-copy="${esc(v)}" title="Copy it">⧉</button>${type === 'tel' && v ? `<a class="jc-mini" href="tel:${esc(v.replace(/[^\d+]/g, ''))}" title="Call it">📞</a>` : type === 'email' && v ? `<a class="jc-mini" href="mailto:${esc(v)}" title="Write to it">✉</a>` : type === 'url' && v ? `<a class="jc-mini" href="${esc(v)}" target="_blank" rel="noopener" title="Open it in a new tab">↗</a>` : ''}<button class="jc-mini" data-mdel="${k}" data-i="${i}" title="Take this one off">×</button></div>`).join('')}
      <button class="jc-b jc-add" data-madd="${k}" data-l="${esc(labels[0])}" title="Add another">＋ ${title.toLowerCase().replace(/s$/, '')}</button></div></div>`;
  }
  function address(n) {
    const f = (k, label, tip, w = '') => `<label class="jc-f${w}" title="${esc(tip)}"><span>${label}</span><input data-t="${k}" value="${esc(tv(n, k))}"></label>`;
    const line = [tv(n, 'adrStreet'), tv(n, 'adrCity'), tv(n, 'adrRegion'), tv(n, 'adrPostcode')].filter(Boolean).join(', ');
    return `<div class="jc-grid">${f('adrStreet', 'Street', 'Street and number')}${f('adrExtended', 'Suite / unit', 'Suite, floor, building, unit')}${f('adrCity', 'City', 'City or town')}${f('adrRegion', 'State', 'State, province or region')}${f('adrPostcode', 'ZIP', 'ZIP or postal code')}${f('adrCountry', 'Country', 'Country (blank for your own)')}</div>
      ${line ? `<div class="jc-row"><a class="jc-b" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(line)}" target="_blank" rel="noopener" title="Find this address on a map (OpenStreetMap, new tab)">🗺 Map</a><button class="jc-b" data-copy="${esc(line)}" title="Copy the whole address">⧉ Copy address</button></div>` : ''}`;
  }
  const backOf = (id, rel, pred = () => true) => live().filter((x) => (x.relations || []).some((r) => r.name === rel && r.to === id) && pred(x));
  const listLinks = (xs, icon) => xs.length ? xs.map((x) => `<a class="jc-chip jc-link" data-open="${x.id}" title="Open ${esc(x.title)}">${icon || ''} ${esc(x.title || 'Untitled')}</a>`).join(' ') : '<span class="jc-hint">none yet</span>';
  // jobs pointing at a card, split by where each stands: what you are working on first
  function byPart(list) {
    if (!list.length) return '<div class="jc-hint">None yet.</div>';
    const order = ['pursuing', 'opportunities', 'history', 'passed', 'gigs', ''];
    const groups = new Map(order.map((k) => [k, []])); for (const x of list) { const k = partOf(x); (groups.get(k) || groups.get('')).push(x); }
    return [...groups].filter(([, xs]) => xs.length).map(([k, xs]) => { const P = PARTS.find(([p]) => p === k); return `<div class="jc-also"><b title="${esc(P ? P[3] : '')}">${P ? P[1] + ' ' + P[2] : 'Other'} (${xs.length})</b> ${listLinks(xs, '💼')}</div>`; }).join('');
  }
  function drawSheet(n, el) {
    el.hidden = false;
    const kind = tv(n, 'jobRef');
    const jobs = (rel) => backOf(n.id, rel, (x) => ['opportunity', 'gig'].includes(tv(x, 'jobCard')));
    let body = '';
    if (kind === 'person') {
      body = `<section class="jc-s"><h4>👤 Name and role</h4><div class="jc-grid">
          ${field(n, 'namePrefix', 'Prefix', 'Mr., Ms., Dr.…')}${field(n, 'nameFirst', 'First', 'First (given) name')}${field(n, 'nameMiddle', 'Middle', 'Middle name or initial')}${field(n, 'nameLast', 'Last', 'Last (family) name')}${field(n, 'nameSuffix', 'Suffix', 'Jr., III…')}${field(n, 'nickname', 'Goes by', 'What they like to be called')}
          ${field(n, 'role', 'Job title', 'Their title or role: recruiter, hiring manager, front desk…')}${field(n, 'dept', 'Department', 'Their team or department')}
          ${picker(n, 'company', 'Company', 'Where they work: links to the company card')}${picker(n, 'location', 'Location', 'Which office or site they are at', true)}
        </div></section>
        <section class="jc-s"><h4>📞 Reach them</h4>${rows(n, 'phone', 'Phones', PHONE_L, 'tel', 'Phone numbers, each with what kind')}${rows(n, 'email', 'Emails', EMAIL_L, 'email', 'Email addresses, each with what kind')}${rows(n, 'website', 'Websites', WEB_L, 'url', 'Profile pages, LinkedIn…')}</section>
        <section class="jc-s"><h4>🔗 Where they come up</h4><div class="jc-also">Jobs: ${listLinks(jobs('contact'), '💼')}</div></section>`;
    } else if (kind === 'company') {
      const locs = S().kidsOf(n.id).map((b) => S().notes.get(b.note)).filter((x) => x && tv(x, 'jobRef') === 'location');
      body = `<section class="jc-s"><h4>🏢 The company</h4><div class="jc-grid">${field(n, 'industry', 'Industry', 'What they do: retail, health care, logistics…')}</div>
          ${rows(n, 'phone', 'Phones', PHONE_L, 'tel', 'Main and HR numbers')}${rows(n, 'email', 'Emails', EMAIL_L, 'email', 'HR, careers, general')}${rows(n, 'website', 'Websites', WEB_L, 'url', 'Their site and careers page')}</section>
        <section class="jc-s"><h4>📍 Locations <button class="jc-b" data-a="newloc" title="Add a place this company has: an office, store, warehouse">＋ Location</button></h4><div class="jc-also">${listLinks(locs, '📍')}</div></section>
        <section class="jc-s"><h4>🔗 With this company</h4><div class="jc-also">People: ${listLinks(backOf(n.id, 'company', (x) => tv(x, 'jobRef') === 'person'), '👤')} <button class="jc-b" data-a="newperson" title="Add a person who works here (filed in People)">＋ Person</button></div></section><section class="jc-s"><h4>⚓ Jobs with this company <button class="jc-b" data-a="newfrom" title="A new job card, already linked to this company">＋ New job here</button></h4>${byPart(jobs('company'))}</section>`;
    } else if (kind === 'location') {
      const co = parentOf(n); const coN = co && S().notes.get(co);
      body = `<section class="jc-s"><h4>📍 Address${coN && tv(coN, 'jobRef') === 'company' ? ` <span class="jc-hint">· a place of <a data-open="${co}">${esc(coN.title)}</a></span>` : ''}</h4>${address(n)}</section>
        <section class="jc-s"><h4>📞 Reach this place</h4>${rows(n, 'phone', 'Phones', PHONE_L, 'tel', 'Front desk, HR, fax…')}${rows(n, 'email', 'Emails', EMAIL_L, 'email', 'Emails for this place')}
          <div class="jc-grid">${field(n, 'hours', 'Hours', 'Office hours, or when a person answers: “Mon–Fri 8–5, call before 10”')}</div></section>
        <section class="jc-s"><h4>🔗 Here</h4><div class="jc-also">People: ${listLinks(backOf(n.id, 'location', (x) => tv(x, 'jobRef') === 'person'), '👤')} <button class="jc-b" data-a="newperson" title="Add a person at this place (filed in People)">＋ Person</button></div><div class="jc-also">Jobs: ${listLinks(jobs('location'), '💼')}</div></section>`;
    } else if (kind === 'source') {
      body = `<section class="jc-s"><h4 title="A job site, an agency, a company’s careers page, or one search you keep running there (“Microsoft · remote jobs”)">🔎 The source</h4><div class="jc-grid">${picker(n, 'company', 'Company', 'For a company’s own careers page or a search at one company: which company')}${field(n, 'lookFor', 'Looking for', 'What this search is for: “remote”, “customer support, part-time”. Jobs from it are kept together under this card.')}${field(n, 'account', 'Account used', 'The account or email you use there: the name only. Passwords belong in your password manager, never here.')}</div>
          ${rows(n, 'website', 'Websites', WEB_L, 'url', 'The site, your saved searches, alerts')}${rows(n, 'phone', 'Phones', PHONE_L, 'tel', 'For an agency: their numbers')}${rows(n, 'email', 'Emails', EMAIL_L, 'email', 'For an agency: their emails')}</section>
        <section class="jc-s"><h4>⚓ Jobs from here <button class="jc-b" data-a="newfrom" title="A new job card, already linked to this source${rels(n, 'company')[0] ? ' and its company' : ''}">＋ New job from here</button>${pairs(n, 'website')[0] ? ` <a class="jc-b" href="${esc(pairs(n, 'website')[0][1])}" target="_blank" rel="noopener" title="Open the search or careers page in a new tab">↗ Open the page</a>` : ''}</h4>${byPart(jobs('source'))}</section>`;
    }
    el.innerHTML = `<div class="jc jc-sheet">${body}<div class="jc-row"><button class="jc-b" data-a="vcard" title="Save this card as a .vcf file: ContactsCraft, Outlook, Google and phones read it">📇 Save as vCard</button><span class="jc-hint">Your own notes go in the page below.</span></div></div>`;
  }
  function drawSheetList(n, el, key) {
    el.hidden = false;
    const want = { people: 'person', companies: 'company', sources: 'source' }[key];
    const all = live().filter((x) => tv(x, 'jobRef') === want || (key === 'companies' && tv(x, 'jobRef') === 'location')).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    const first = (x, k) => (pairs(x, k)[0] || ['', ''])[1];
    const org = (x) => rels(x, 'company').map((id) => M().titleOf(id)).join(', ') || (tv(x, 'jobRef') === 'location' ? M().titleOf(parentOf(x)) : '');
    const icon = { person: '👤', company: '🏢', location: '📍', source: '🔎' };
    el.innerHTML = `<div class="jc jc-list"><div class="jc-row"><button class="mc-btn mc-primary" data-a="newref" data-kind="${want}" title="Add a ${want} card here">＋ New ${want}</button><span class="jc-hint">${all.length} card${all.length === 1 ? '' : 's'} · the contact sheet</span><span class="mc-grow"></span>${all.length ? '<button class="jc-b" data-a="vcards" title="Save every card here as one .vcf file">📇 Save all as vCard</button>' : ''}</div>
      ${all.length ? `<table class="jc-tab"><thead><tr><th>Name</th><th>${key === 'people' ? 'Company · title' : key === 'companies' ? 'Part of' : 'Account'}</th><th>Phone</th><th>Email</th><th>${key === 'sources' ? 'Website' : 'City'}</th></tr></thead><tbody>
        ${all.map((x) => `<tr><td><a data-open="${x.id}" title="Open this card">${icon[tv(x, 'jobRef')]} ${esc(x.title || 'Untitled')}</a></td><td>${esc(key === 'people' ? [org(x), tv(x, 'role')].filter(Boolean).join(' · ') : key === 'companies' ? (tv(x, 'jobRef') === 'location' ? org(x) : '') : tv(x, 'account'))}</td><td>${first(x, 'phone') ? `<a href="tel:${esc(first(x, 'phone').replace(/[^\d+]/g, ''))}" title="Call">${esc(first(x, 'phone'))}</a>` : ''}</td><td>${first(x, 'email') ? `<a href="mailto:${esc(first(x, 'email'))}" title="Write">${esc(first(x, 'email'))}</a>` : ''}</td><td>${esc(key === 'sources' ? first(x, 'website') : tv(x, 'adrCity'))}</td></tr>`).join('')}
      </tbody></table>` : ''}</div>`;
  }
  // vCard 3.0, the form ContactsCraft, Outlook, Google and phones all read
  function vcard(x) {
    const e = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
    const kind = tv(x, 'jobRef'); const L = ['BEGIN:VCARD', 'VERSION:3.0'];
    if (kind === 'person') { L.push(`N:${e(tv(x, 'nameLast'))};${e(tv(x, 'nameFirst'))};${e(tv(x, 'nameMiddle'))};${e(tv(x, 'namePrefix'))};${e(tv(x, 'nameSuffix'))}`, `FN:${e(x.title)}`); const c = rels(x, 'company')[0]; if (c || tv(x, 'dept')) L.push(`ORG:${e(c ? M().titleOf(c) : '')}${tv(x, 'dept') ? ';' + e(tv(x, 'dept')) : ''}`); if (tv(x, 'role')) L.push(`TITLE:${e(tv(x, 'role'))}`); if (tv(x, 'nickname')) L.push(`NICKNAME:${e(tv(x, 'nickname'))}`); }
    else { const org = kind === 'location' ? [M().titleOf(parentOf(x)), x.title] : [x.title]; L.push(`N:${e(org[0])};;;;`, `FN:${e(org.join(' — '))}`, `ORG:${org.map(e).join(';')}`, 'X-ABShowAs:COMPANY'); }
    for (const [l, v] of pairs(x, 'phone')) if (v) L.push(`TEL;TYPE=${e(l.toUpperCase() || 'VOICE')}:${e(v)}`);
    for (const [l, v] of pairs(x, 'email')) if (v) L.push(`EMAIL;TYPE=INTERNET,${e(l.toUpperCase() || 'WORK')}:${e(v)}`);
    for (const [, v] of pairs(x, 'website')) if (v) L.push(`URL:${e(v)}`);
    if (tv(x, 'adrStreet') || tv(x, 'adrCity')) L.push(`ADR;TYPE=WORK:${e(tv(x, 'adrPobox'))};${e(tv(x, 'adrExtended'))};${e(tv(x, 'adrStreet'))};${e(tv(x, 'adrCity'))};${e(tv(x, 'adrRegion'))};${e(tv(x, 'adrPostcode'))};${e(tv(x, 'adrCountry'))}`);
    if (tv(x, 'hours')) L.push(`NOTE:${e('Hours: ' + tv(x, 'hours'))}`);
    L.push('END:VCARD'); return L.join('\r\n');
  }
  function saveVcf(list, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([list.map(vcard).join('\r\n') + '\r\n'], { type: 'text/vcard' })); a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.vcf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function readRows(k) { const n = cur(); const vals = [...host.querySelectorAll(`.jc-mrow[data-mk="${k}"]`)].map((r) => `${r.querySelector('.ml').value}|${r.querySelector('.mv').value.trim()}`); setTags(n, k, vals); clearTimeout(readRows.t); readRows.t = setTimeout(() => save(n), 400); }
  function personTitle(n) { if (tv(n, 'jobRef') !== 'person') return; const t = [tv(n, 'namePrefix'), tv(n, 'nameFirst'), tv(n, 'nameMiddle'), tv(n, 'nameLast'), tv(n, 'nameSuffix')].filter(Boolean).join(' '); if (t && n.title !== t) { n.title = t; const ti = $('#title'); if (ti) ti.value = t; clearTimeout(personTitle.t); personTitle.t = setTimeout(() => M().drawTree(), 300); } }

  // ---------------------------------------------------------------- what the card does
  const cur = () => S().notes.get(curId);
  function autoTitle(n) {
    if (tv(n, 'jobAutoTitle') !== '1') return;
    const c = rels(n, 'company').map((id) => M().titleOf(id))[0];
    const t = [tv(n, 'jobTitle'), c].filter(Boolean).join(' — ') || 'New opportunity';
    if (n.title !== t) { n.title = t; const ti = $('#title'); if (ti) ti.value = t; clearTimeout(autoTitle.t); autoTitle.t = setTimeout(() => M().drawTree(), 300); }
  }
  // typing your own title stops the automatic one
  document.addEventListener('input', (e) => { if (e.target.id !== 'title') return; const n = cur(); if (n && tv(n, 'jobAutoTitle') === '1' && host && !host.hidden) { setTag(n, 'jobAutoTitle', ''); save(n); } });

  function onInput(e) {
    const n = cur(); if (!n) return;
    const t = e.target;
    if (t.closest('.jc-mrow')) return readRows(t.closest('.jc-mrow').dataset.mk);
    if (t.dataset.t) { setTag(n, t.dataset.t, t.value.trim()); if (t.dataset.t.startsWith('name')) personTitle(n); confirm(n, t.dataset.t); if (t.dataset.t.startsWith('pay')) confirm(n, 'payFrom'); t.closest('.jc-f')?.classList.remove('sug'); if (t.dataset.t === 'jobTitle') autoTitle(n); clearTimeout(onInput.t); onInput.t = setTimeout(() => save(n), 400); if (t.dataset.t === 'postingUrl' && e.type === 'change') redraw(); return; }
    if (t.dataset.multi) { const vals = [...host.querySelectorAll(`[data-multi="${t.dataset.multi}"]:checked`)].map((x) => x.value); setTags(n, t.dataset.multi, vals); confirm(n, t.dataset.multi); save(n); redraw(); return; }
    if (t.dataset.lgt) { const l = S().notes.get(t.closest('tr').dataset.lg); setTag(l, t.dataset.lgt, t.value.trim()); if (t.dataset.lgt === 'lgDate') l.title = `Day · ${tv(l, 'lgDate')}`; clearTimeout(onInput.l); onInput.l = setTimeout(() => { save(l); }, 300); redrawSums(); return; }
    if (t.dataset.ivt) { const iv = S().notes.get(t.closest('tr').dataset.iv); setTag(iv, t.dataset.ivt, t.value.trim()); if (t.dataset.ivt === 'ivDate' || t.dataset.ivt === 'ivKind') iv.title = `Interview · ${tv(iv, 'ivDate')}${tv(iv, 'ivKind') ? ' · ' + tv(iv, 'ivKind') : ''}`; clearTimeout(onInput.i); onInput.i = setTimeout(() => save(iv), 400); return; }
    if (t.dataset.rel && e.type === 'input' && t.isConnected) showMatches(t);
  }
  // it moved in the tree: open it where it is now, so the crumbs and the outline follow
  function moved(n) { const b = jobBranch(n); M().flushEdit(); if (b) M().openBranch(b.id); else redraw(); }
  // totals follow the log without losing your place in it
  function redrawSums() { const n = cur(); const box = host && host.querySelector('.jc-sums'); if (n && box) box.innerHTML = sumsHtml(logsOf(n)); }
  function redraw() { const n = cur(); if (n && host) { const y = host.closest('.mc-view')?.scrollTop; draw(n, host); if (y != null) host.closest('.mc-view').scrollTop = y; } }

  function onClick(e) {
    const n = cur(); if (!n) return;
    const a = e.target.closest('[data-a],[data-stage],[data-gst],[data-open],[data-unrel],[data-rate],[data-pick],[data-copy],[data-madd],[data-mdel]');
    if (!a) { if (!e.target.closest('.jc-dd, [data-rel]')) hideMatches(); return; }
    if (a.dataset.open) { e.preventDefault(); M().open(a.dataset.open); return; }
    if (a.dataset.pick) { e.preventDefault(); return pick(a); }
    if (a.dataset.unrel) { setRels(n, a.dataset.unrel, rels(n, a.dataset.unrel).filter((id) => id !== a.dataset.id)); autoTitle(n); save(n); if (['source', 'company'].includes(a.dataset.unrel) && tv(n, 'jobCard') === 'opportunity') { regroup(n); return moved(n); } return redraw(); }
    if (a.dataset.rate) { const r = +a.dataset.rate; setTag(n, 'rating', +tv(n, 'rating') === r ? '' : r); save(n); return redraw(); }
    if (a.dataset.copy != null) { navigator.clipboard?.writeText(a.dataset.copy); M().toast('Copied: ' + a.dataset.copy); return; }
    if (a.dataset.madd) { n.tags.push({ name: a.dataset.madd, value: a.dataset.l + '|' }); save(n); redraw(); const r = host.querySelectorAll(`.jc-mrow[data-mk="${a.dataset.madd}"] .mv`); r[r.length - 1]?.focus(); return; }
    if (a.dataset.mdel) { const v = tvs(n, a.dataset.mdel); v.splice(+a.dataset.i, 1); setTags(n, a.dataset.mdel, v); save(n); return redraw(); }
    if (a.dataset.gst) { setTag(n, 'gigStatus', a.dataset.gst); save(n); M().drawTree(); return redraw(); }
    if (a.dataset.stage) {
      const s = a.dataset.stage; setTag(n, 'stage', s);
      if (['applied', 'interviewing', 'offer'].includes(s)) { if (!tv(n, 'dateApplied')) setTag(n, 'dateApplied', today()); moveTo(n, 'pursuing'); } else moveTo(n, 'opportunities');
      save(n); M().toast(['applied', 'interviewing', 'offer'].includes(s) ? 'In Pursuing prospects now.' : 'In Opportunities.'); return moved(n);
    }
    const act = a.dataset.a;
    if (act === 'new') return newOpportunity();
    if (act === 'newgig') return newGig();
    if (act === 'resumein') return resumeDialog();
    if (act === 'resumemap') { M().open(a.dataset.id); return M().view('tree'); }
    if (act === 'newfrom') { const job = newOpportunity(); if (!job) return; const k = tv(n, 'jobRef'); if (k === 'source') { setRels(job, 'source', [n.id]); const c = rels(n, 'company')[0]; if (c) setRels(job, 'company', [c]); } if (k === 'company') setRels(job, 'company', [n.id]); autoTitle(job); save(job); regroup(job); return moved(job); }
    if (act === 'vcard') return saveVcf([n], n.title || 'contact');
    if (act === 'vcards') { const want = { people: 'person', companies: 'company', sources: 'source' }[tv(n, 'jobPart')]; return saveVcf(live().filter((x) => tv(x, 'jobRef') === want || (want === 'company' && tv(x, 'jobRef') === 'location')), n.title || 'contacts'); }
    if (act === 'newref' || act === 'newloc' || act === 'newperson') {
      const kind = act === 'newloc' ? 'location' : act === 'newperson' ? 'person' : a.dataset.kind; const rel = kind === 'person' ? 'contact' : kind;
      return M().ask(`Name of the new ${kind}`, '', (t) => { t = (t || '').trim(); if (!t) return; const id = act === 'newloc' ? (() => { const x = S().newNote({ title: t, tags: [{ name: 'jobRef', value: 'location' }, { name: 'mcIcon', value: '📍' }] }); S().place(x.id, n.id, 99999); S().saveTree(); return x.id; })() : makeRef(rel, t, n); M().drawTree(); M().open(id); });
    }
    if (act === 'log') { const l = S().newNote({ title: `Day · ${today()}`, tags: [{ name: 'gigLog', value: '' }, { name: 'lgDate', value: today() }, { name: 'mcIcon', value: '🗓' }] }); S().place(l.id, n.id, -Date.now() / 1000); S().saveTree(); M().drawTree(); redraw(); const x = host.querySelector(`tr[data-lg="${l.id}"] [data-lgt=lgHours]`); x && x.focus(); return; }
    if (act === 'paste') return pasteDialog(n);
    if (act === 'iv') { const iv = S().newNote({ title: `Interview · ${today()}`, tags: [{ name: 'interview', value: '' }, { name: 'ivDate', value: today() }, { name: 'mcIcon', value: '🗣' }] }); S().place(iv.id, n.id, 1000 + Date.now() / 1e9); S().saveTree(); if (tv(n, 'stage') !== 'offer') { setTag(n, 'stage', 'interviewing'); if (!tv(n, 'dateApplied')) setTag(n, 'dateApplied', today()); moveTo(n, 'pursuing'); save(n); } M().drawTree(); return redraw(); }
    if (act === 'close') return closeDialog(n);
    if (act === 'took') { setTag(n, 'startDate', today()); moveTo(n, 'history'); save(n); M().toast('Congratulations. It is in Job History now: set the real start date on the card.', 5000); return moved(n); }
    if (act === 'reopen') { setTag(n, 'closedWhy', ''); setTag(n, 'closedDate', ''); setTag(n, 'startDate', ''); moveTo(n, 'pursuing'); save(n); return moved(n); }
  }

  // ---------------------------------------------------------------- linking cards (company, location, source, résumé, person)
  let dd = null;
  function hideMatches() { if (dd) { dd.remove(); dd = null; } }
  function refsOf(rel) { const want = REF[rel][2]; return live().filter((x) => tv(x, 'jobRef') === want).sort((a, b) => (a.title || '').localeCompare(b.title || '')); }
  function showMatches(inp) {
    const rel = inp.dataset.rel; const q = inp.value.trim().toLowerCase(); const n = cur();
    const taken = new Set(rels(n, rel));
    let list = refsOf(rel).filter((x) => !taken.has(x.id) && (!q || (x.title || '').toLowerCase().includes(q)));
    if (rel === 'location') { const cs = new Set(rels(n, 'company')); list.sort((a, b) => (cs.has(parentOf(b)) - cs.has(parentOf(a)))); }
    list = list.slice(0, 8);
    hideMatches(); dd = document.createElement('div'); dd.className = 'jc-dd';
    const [, icon, what] = REF[rel];
    dd.innerHTML = list.map((x) => `<button data-pick="${x.id}" data-rel="${rel}">${icon} ${esc(x.title)}${rel === 'location' && parentOf(x) ? ` <i>${esc(M().titleOf(parentOf(x)))}</i>` : ''}</button>`).join('')
      + (q && !list.some((x) => (x.title || '').toLowerCase() === q) ? `<button data-pick="new" data-rel="${rel}" data-text="${esc(inp.value.trim())}" title="Make a new ${what} card with this name">＋ New ${what}: “${esc(inp.value.trim())}”</button>` : '')
      ;
    if (!dd.innerHTML) { dd = null; return; }
    const r = inp.getBoundingClientRect(); Object.assign(dd.style, { left: r.left + 'px', top: r.bottom + 2 + 'px', minWidth: Math.max(220, r.width) + 'px' });
    document.body.append(dd);
    dd.addEventListener('mousedown', (e) => { const b = e.target.closest('[data-pick]'); if (b) { e.preventDefault(); pick(b, inp); } });
  }
  const parentOf = (x) => { const b = S().placesOf(x.id)[0]; return b ? b.parent : ''; };
  function pick(b, inp) {
    const n = cur(); const rel = b.dataset.rel; let id = b.dataset.pick;
    if (id === 'new') id = makeRef(rel, b.dataset.text, n);
    if (!id) return;
    const multi = ['location', 'source', 'contact'].includes(rel);
    setRels(n, rel, multi ? [...rels(n, rel), id] : [id]);
    if (pending[n.id]) delete pending[n.id][rel]; confirm(n, rel);
    autoTitle(n); save(n); hideMatches(); if (rel === 'source' || rel === 'company') { const b0 = jobBranch(n); regroup(n); if (jobBranch(n) !== b0 || (b0 && jobBranch(n).parent !== b0.parent)) return moved(n); } redraw();
    setTimeout(() => { const i = host.querySelector(`input[data-rel="${rel}"]`); if (i && multi) i.focus(); }, 20);
  }
  function makeRef(rel, text, n) {
    ensure();
    const [folder, icon, what] = REF[rel];
    let parent = part(folder);
    if (rel === 'location') { const c = rels(n, 'company')[0]; if (c) parent = S().notes.get(c); else M().toast('Tip: pick the company first, and its locations go under it.', 4000); }
    const tags = [{ name: 'jobRef', value: what }, { name: 'mcIcon', value: icon }];
    const body = { resume: '<p>Paste or write this version. Once sent, leave it as it is: make a new version for changes.</p>' }[rel] || '';
    if (rel === 'contact') { const parts = text.trim().split(/\s+/); if (parts.length > 1) { tags.push({ name: 'nameFirst', value: parts[0] }, { name: 'nameLast', value: parts.slice(1).join(' ') }); } else tags.push({ name: 'nameFirst', value: text.trim() }); }
    const x = S().newNote({ title: text, tags, html: body });
    if (rel === 'contact' && n) { const c = rels(n, 'company'), l = rels(n, 'location'); x.relations = []; if (tv(n, 'jobRef') === 'company') c.unshift(n.id); if (tv(n, 'jobRef') === 'location') { l.unshift(n.id); const pc = parentOf(n); if (pc && tv(S().notes.get(pc) || {}, 'jobRef') === 'company') c.unshift(pc); } if (c[0]) x.relations.push({ name: 'company', to: c[0] }); if (l[0]) x.relations.push({ name: 'location', to: l[0] }); save(x); } S().place(x.id, parent.id, 99999); S().saveTree(); M().drawTree();
    return x.id;
  }

  // ---------------------------------------------------------------- the paste box and the close box
  // ---------------------------------------------------------------- résumés as maps
  // A résumé brought in becomes a tree: its sections, each job (firm, title, dates, place as tags) with its duties and
  // accomplishments as leaves, education, skills, the tables of tools as single items. The page of the top note keeps the
  // text exactly as it came in. Layouts differ, so what it cannot place stays as a plain leaf where it was: nothing is lost.
  const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s+';
  const DR = new RegExp(`((?:${MON})?(?:19|20)\\d\\d)\\s*(?:-|–|—|to)\\s*((?:${MON})?(?:19|20)\\d\\d|present|current|now)`, 'i');
  const HEAD = /^(candidate summary|summary|professional summary|overview|profile|objective|career objective|education|key competencies.*|competencies|core competencies|skills.*|technical skills|technology|technologies|tools|professional experience|experience|work experience|work history|employment.*|additional experience|other experience|certifications?|licenses?|references|awards|projects|volunteer.*|interests)\s*:?$/i;
  const LABEL = /^(primary duties|duties|responsibilities|key accomplishments?|accomplishments|achievements|highlights)\s*:?$/i;
  const ROLEWORD = /\b(manager|director|engineer|administrator|supervisor|lead|ceo|cto|cio|officer|analyst|developer|technician|specialist|consultant|architect|coordinator|president|partner|owner|assistant|representative|agent|instructor|tester)\b/i;
  const SECICON = (h) => /summary|profile|overview|objective/i.test(h) ? '📝' : /educat/i.test(h) ? '🎓' : /experience|employment|history/i.test(h) ? '💼' : /competenc|skill/i.test(h) ? '🧩' : /technolog|tools/i.test(h) ? '🛠' : /certif|licen/i.test(h) ? '📜' : '📂';
  const clip = (t, n = 90) => { t = t.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(' '), 40)) + '…'; };
  const isBullet = (l) => /^\s*([.•·▪■●◦*–-]|o)\s+\S/.test(l) && !/^\s*-\s*\d/.test(l);
  const unBullet = (l) => l.replace(/^\s*([.•·▪■●◦*–-]|o)\s+/, '').trim();

  function parseResume(text) {
    const node = (title, icon, extra = {}) => ({ title: clip(title), icon, html: title.length > 90 ? `<p>${esc(title.trim())}</p>` : '', tags: [], kids: [], ...extra });
    const lines = text.replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n').map((l) => l.replace(/\s+$/, ''));
    const root = { kids: [] };
    const contact = node('Contact', '👤'), opening = node('Opening notes', '🎯');
    let sec = null, job = null, group = null, sub = null, tableCols = null, pendingCo = [], lastHead = '';
    const add = (n) => { (group || job || sub || sec || opening).kids.push(n); return n; };
    const startSec = (h) => { sec = node(h.replace(/:$/, ''), SECICON(h)); root.kids.push(sec); job = group = sub = null; tableCols = null; pendingCo = []; lastHead = h.toLowerCase(); };
    const flushTable = () => {   // a table's columns, each cell split into its items; a cell that runs on over lines is joined
      if (!tableCols) return; const items = [];
      for (const col of tableCols) { let curI = '';
        for (let ci = 0; ci < col.length; ci++) { const cell = col[ci];
          if (cell === '\u0000') { if (curI) items.push(curI); curI = ''; continue; }   // an empty row: items end there
          const dot = isBullet(cell), f = (dot ? unBullet(cell) : cell).replace(/\s*\($/, '');   // Word’s own bullet starts a new item; a stray “(” at the end goes
          const open = (curI.match(/\(/g) || []).length > (curI.match(/\)/g) || []).length;
          const closesSoon = col.slice(ci, ci + 3).some((x) => x !== '\u0000' && (x.match(/\)/g) || []).length > (x.match(/\(/g) || []).length);   // the open “(” really is closed a line or two on
          const runsOn = (open && (!dot || closesSoon)) || (!dot && (/^[a-z)&]/.test(f) || /[\/,&-]$/.test(curI) || /\b(including|and|or|of|for|with|to|the|in)$/i.test(curI)));
          if (curI && runsOn) curI += ' ' + f; else { if (curI) items.push(curI.replace(/\($/, '').trim()); curI = f; } }
        if (curI) items.push(curI); }
      for (const it of items) add(node(it, '•')); tableCols = null;
    };
    const roleFirst = (a, b) => (ROLEWORD.test(b || '') && !ROLEWORD.test(a || '')) ? [b, a] : [a, b];
    const newJob = (firmTitle, roleTitle, from, to, place) => {
      if (!sec) startSec('Experience');
      const [role, firm] = roleFirst(roleTitle || '', firmTitle || '');
      job = node(`${role || 'Job'}${firm ? ' — ' + firm : ''} (${from}–${to})`, '💼', { tags: [{ name: 'rsKind', value: 'job' }, { name: 'rsFirm', value: firm }, { name: 'rsRole', value: role }, { name: 'rsFrom', value: from }, { name: 'rsTo', value: to }, ...(place ? [{ name: 'rsPlace', value: place }] : [])] });
      sec.kids.push(job); group = null; sub = null;
    };
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i], l = raw.trim();
      if (!l) { if (tableCols && !(lines[i + 1] || '').trim().startsWith('|')) flushTable(); continue; }
      if (/^-{5,}$/.test(l)) continue;
      if (l.startsWith('|')) {   // a table row: cells side by side
        const cells = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        tableCols = tableCols || cells.map(() => []); if (cells.every((c) => !c)) { tableCols.forEach((col) => col.push('\u0000')); continue; }
        cells.forEach((c, k) => { if (c) (tableCols[k] = tableCols[k] || []).push(c); }); continue;
      }
      flushTable();
      if (HEAD.test(l) && l.length < 50) { startSec(l); continue; }
      // before any section: a name and a contact line, or opening notes
      if (!sec) {
        if (!root.kids.includes(contact) && /^[A-Z][\w.'-]+(\s+[A-Z][\w.'-]*){1,3}$/.test(l) && !contact.kids.length) { contact.title = l; contact.tags.push({ name: 'rsKind', value: 'name' }); root.kids.push(contact); continue; }
        if (/\|/.test(l) && /@|\d{3}[\s.-]\d{3}/.test(l)) { if (!root.kids.includes(contact)) root.kids.push(contact); for (const part of l.split('|').map((x) => x.trim()).filter(Boolean)) contact.kids.push(node(part, /@/.test(part) ? '✉' : /\d{3}/.test(part) ? '📞' : '📍')); continue; }
        if (!root.kids.includes(opening)) root.kids.push(opening);
        if (/^\s*o\s+/.test(raw) && opening.kids.length) { const last = opening.kids[opening.kids.length - 1]; last.kids.push(node(unBullet(raw), '◦')); continue; }
        opening.kids.push(node(isBullet(raw) ? unBullet(raw) : l, '•')); continue;
      }
      const inExp = /experience|employment|history/.test(lastHead), inEdu = /educat/.test(lastHead);
      const dr = l.match(DR);
      if (inExp && l.includes('|') && dr) {   // “Title | Company | 2007 to 2017”
        const parts = l.split('|').map((x) => x.trim()).filter((x) => x && !DR.test(x));
        newJob(parts[1] || '', parts[0] || '', dr[1], dr[2], parts[2] || ''); continue;
      }
      if (inExp && dr && !isBullet(raw)) {   // “Company <tab> dates”, then the title (and place) on the next line
        const head = l.replace(DR, '').replace(/\t+/g, ' ').trim();
        if (pendingCo.length) { newJob(pendingCo.map((c) => c.split('\t')[0].trim()).join(' / '), head, dr[1], dr[2], pendingCo.map((c) => (c.split('\t')[1] || '').trim()).filter(Boolean).join(' / ')); pendingCo = []; continue; }
        const next = (lines[i + 1] || '').trim(); const [nt, np] = next.split('\t').map((x) => (x || '').trim());
        if (next && !isBullet(lines[i + 1]) && !LABEL.test(next) && !DR.test(next) && next.length < 90) { newJob(head, nt, dr[1], dr[2], np || ''); i++; }
        else newJob(head, '', dr[1], dr[2], '');
        continue;
      }
      if (inExp && !job && !isBullet(raw) && /\t/.test(raw) && !LABEL.test(l)) { pendingCo.push(l); continue; }
      if (inExp && !isBullet(raw) && /\t/.test(raw) && !LABEL.test(l) && !DR.test(l)) {   // “Firm <tab> place” lines stacked right above “Title <tab> dates”
        let k = i + 1; while (k < lines.length && k < i + 4 && lines[k].trim() && !DR.test(lines[k]) && /\t/.test(lines[k]) && !isBullet(lines[k])) k++;
        if (k < lines.length && lines[k].trim() && DR.test(lines[k]) && !isBullet(lines[k])) { pendingCo.push(l); job = null; continue; }
      }
      if (LABEL.test(l)) { if (!job) { add(node(l, '📌')); continue; } group = node(l.replace(/:$/, ''), /accompl|achiev|highlight/i.test(l) ? '🏆' : '🔧'); job.kids.push(group); continue; }
      if (inEdu && /(19|20)\d\d\s*$/.test(l)) {   // a degree with its year; the school on the next line joins it
        const yr = l.match(/((?:19|20)\d\d)\s*$/)[1]; const deg = l.replace(/\t+/g, ' ').trim();
        const ed = node(deg, '🎓', { tags: [{ name: 'rsKind', value: 'education' }, { name: 'rsYear', value: yr }] }); sec.kids.push(ed);
        const next = (lines[i + 1] || '').trim(); if (next && !/(19|20)\d\d\s*$/.test(next) && !HEAD.test(next)) { ed.kids.push(node(next.replace(/\t+/g, ' · '), '🏫')); i++; }
        continue;
      }
      if (!isBullet(raw) && l.length < 40 && !/[.:]$/.test(l) && !job && !/\t/.test(raw) && /skill|abilit|competenc/.test(lastHead)) { sub = node(l, '🧩'); sec.kids.push(sub); continue; }
      if (/^[A-Z][\w &/]{2,30}:\s+\S/.test(l) && !job) { add(node(l, '▸')); continue; }   // “Location: Castle Rock”
      if (job && !group && !isBullet(raw) && !job.about) { job.about = l; job.html = `<p>${esc(l)}</p>`; continue; }   // the line about the firm
      add(node(isBullet(raw) ? unBullet(raw) : l.replace(/\t+/g, ' · '), isBullet(raw) ? '•' : '▫'));
    }
    flushTable();
    return root.kids.filter((k) => k.kids.length || k.tags.length);
  }

  function buildMap(name, from, text, html) {
    if (!ensure()) return null;
    const parts = parseResume(text);
    const top = S().newNote({ title: name, tags: [{ name: 'resumeMap', value: today() }, { name: 'resumeFrom', value: from }, { name: 'mcIcon', value: '🗺' }], html: `<p><i>Brought in ${esc(stamp())} from ${esc(from)}. This page keeps the résumé as it came in; the map holds its parts.</i></p>` + (html || `<pre>${esc(text)}</pre>`) });
    S().place(top.id, part('resume').id, -Date.now() / 1000);
    let count = 0;
    const put = (nd, parent, pos) => { const x = S().newNote({ title: nd.title, tags: [...nd.tags, { name: 'mcIcon', value: nd.icon }], html: nd.html || '' }); S().place(x.id, parent, pos); count++; nd.kids.forEach((k, i) => put(k, x.id, i * 10)); };
    parts.forEach((nd, i) => put(nd, top.id, i * 10));
    S().saveTree(); M().drawTree();
    return { top, count, jobs: parts.reduce((a, p) => a + p.kids.filter((k) => k.tags.some((t) => t.name === 'rsKind' && t.value === 'job')).length, 0) };
  }

  // a .docx is a zip; its words are in word/document.xml: paragraphs (bullets marked), tables as | cell | rows
  async function docxText(file) {
    const z = MCZip.read(await file.arrayBuffer()); const e = z.get('word/document.xml'); if (!e) throw new Error('not a Word .docx');
    const xml = new DOMParser().parseFromString(await MCZip.text(e), 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const ptext = (p) => { let t = ''; p.querySelectorAll('*').forEach((r) => { if (r.namespaceURI !== W) return; if (r.localName === 't') t += r.textContent; else if (r.localName === 'tab') t += '\t'; else if (r.localName === 'br' || r.localName === 'cr' || (r.localName === 'p' && t)) t += '\n'; /* a text box’s own paragraphs sit inside this one */ }); return (p.getElementsByTagNameNS(W, 'numPr').length ? '• ' : '') + t; };
    const out = []; const body = xml.getElementsByTagNameNS(W, 'body')[0];
    for (const el of body.children) {
      if (el.localName === 'p') out.push(ptext(el));
      else if (el.localName === 'tbl') { for (const tr of el.getElementsByTagNameNS(W, 'tr')) for (const tc of tr.getElementsByTagNameNS(W, 'tc')) for (const p of tc.getElementsByTagNameNS(W, 'p')) { const t = ptext(p).trim(); if (t) out.push('|' + t + '|'); } out.push(''); }
    }
    return out.join('\n');
  }

  function resumeDialog() {
    const back = $('#dialog'), d = back.firstElementChild;
    d.innerHTML = `<header>📥 Bring in a résumé</header><div class="body jc-paste">
      <p class="jc-hint">Pick a Word file (.docx) or a text file, or open the résumé in Word and paste it here (Ctrl+A, Ctrl+C there; Ctrl+V here). An old .doc: paste it, or save it as .docx in Word first. It becomes a map in 🧾 Résumé; the page keeps it exactly as it came.</p>
      <label class="jc-f" title="What to call this map"><span>Name</span><input id="rsName" value="Original résumé"></label>
      <label class="jc-f" title="A Word .docx or a .txt file"><span>File</span><input type="file" id="rsFile" accept=".docx,.txt,.md,text/plain"></label>
      <div id="rsBox" class="jc-box" contenteditable="true" aria-label="Or paste the résumé here"></div></div><footer></footer>`;
    const foot = d.querySelector('footer'); let fileText = '', fileName = '';
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'mc-btn ' + cls; b.textContent = label; b.onclick = fn; foot.append(b); };
    $('#rsFile').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; fileName = f.name;
      if (/\.doc$/i.test(f.name)) { M().toast('An old .doc can’t be read in a browser: open it in Word and paste it, or save it as .docx.', 7000); e.target.value = ''; return; }
      try { fileText = /\.docx$/i.test(f.name) ? await docxText(f) : await f.text(); $('#rsBox').innerText = fileText; if ($('#rsName').value === 'Original résumé') $('#rsName').value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); }
      catch (err) { M().toast('Could not read that file: ' + err.message, 6000); }
    };
    btn('Cancel', '', () => { back.hidden = true; });
    btn('Make the map', 'mc-primary', () => {
      const box = $('#rsBox');
      // tables pasted from Word: each cell's lines become | item | rows, so they come in as single items
      for (const tb of [...box.querySelectorAll('table')]) { const pre = document.createElement('pre'); pre.textContent = [...tb.querySelectorAll('td,th')].flatMap((c) => c.innerText.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => `|${x}|`)).join('\n') + '\n'; tb.replaceWith(pre); }
      for (const li of [...box.querySelectorAll('li')]) li.prepend('• ');
      const text = fileText && box.innerText.trim() === fileText.trim() ? fileText : box.innerText;
      if (!text.trim()) return M().toast('Nothing to read yet.');
      const r = buildMap($('#rsName').value.trim() || 'Résumé', fileName || 'pasted text', text, fileText ? '' : (M().editor && M().editor() && M().editor().tools.cleanHtml(box.innerHTML)));
      back.hidden = true; if (!r) return;
      M().toast(`Map made: ${r.count} parts, ${r.jobs} job${r.jobs === 1 ? '' : 's'}. Fix anything by hand: it is all plain notes.`, 6000);
      M().open(r.top.id); M().view('tree');
    });
    back.hidden = false;
  }
  function drawResumes(n, el, kids) {
    el.hidden = false;
    const maps = kids.filter((x) => has(x, 'resumeMap'));
    const jobsIn = (m) => { let c = 0; const walk = (id) => { for (const b of S().kidsOf(id)) { const x = S().notes.get(b.note); if (!x) continue; if (tv(x, 'rsKind') === 'job') c++; walk(x.id); } }; walk(m.id); return c; };
    el.innerHTML = `<div class="jc jc-list"><div class="jc-row"><button class="mc-btn mc-primary" data-a="resumein" title="A résumé from a Word file or pasted text becomes a map: sections, jobs, duties, skills">📥 Bring in a résumé…</button><span class="jc-hint">${maps.length} résumé${maps.length === 1 ? '' : 's'} here</span></div>
      ${maps.length ? `<table class="jc-tab"><thead><tr><th>Résumé</th><th title="Where it came from">From</th><th title="When it was brought in">Brought in</th><th title="Jobs found in it">Jobs</th><th></th></tr></thead><tbody>${maps.map((m) => `<tr><td><a data-open="${m.id}">${esc(m.title)}</a></td><td>${esc(tv(m, 'resumeFrom'))}</td><td>${esc(tv(m, 'resumeMap'))}</td><td>${jobsIn(m)}</td><td><button class="jc-b" data-a="resumemap" data-id="${m.id}" title="See it as a mind map (Tree view)">🌳 Map</button></td></tr>`).join('')}</tbody></table>` : ''}</div>`;
  }

  function pasteDialog(n) {
    const back = $('#dialog'), d = back.firstElementChild;
    d.innerHTML = `<header>📋 Paste the posting</header><div class="body jc-paste">
      <p class="jc-hint">Copy the whole job ad from the site (Ctrl+A, Ctrl+C there) and paste it here (Ctrl+V). A copy dated ${esc(stamp())} is kept inside this job; empty fields are filled from it where the wording is plain, marked for you to check.</p>
      <label class="jc-f" title="The address of the posting, if you have it"><span>Link</span><input type="url" id="jcUrl" placeholder="https://…" value="${esc(tv(n, 'postingUrl'))}"></label>
      <div id="jcBox" class="jc-box" contenteditable="true" aria-label="Paste the posting here"></div></div><footer></footer>`;
    const foot = d.querySelector('footer');
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'mc-btn ' + cls; b.textContent = label; b.onclick = fn; foot.append(b); };
    btn('Cancel', '', () => { back.hidden = true; });
    btn('Keep this copy', 'mc-primary', () => {
      const box = $('#jcBox'); const text = box.innerText.trim(); if (!text) return M().toast('Nothing pasted yet.');
      const ed = M().editor && M().editor(); const clean = ed && ed.tools && ed.tools.cleanHtml ? ed.tools.cleanHtml(box.innerHTML) : esc(text).replace(/\n/g, '<br>');
      const when = stamp(); const url = $('#jcUrl').value.trim();
      const copy = S().newNote({ title: `Posting copy · ${when}`, tags: [{ name: 'postingCopy', value: when }, { name: 'mcIcon', value: '📋' }], html: (url ? `<p>From <a href="${esc(url)}">${esc(url)}</a></p>` : '') + clean });
      S().place(copy.id, n.id, -Date.now() / 1000); S().saveTree();
      if (url) setTag(n, 'postingUrl', url);
      // fill what is empty; what is filled stays yours
      const got = readPosting(text); const sugs = new Set(tvs(n, 'jobSug'));
      for (const k of ['jobTitle', 'jobId', 'payFrom', 'payTo', 'payPer', 'jobType']) if (got[k] && !tv(n, k)) { setTag(n, k, got[k]); sugs.add(k); }
      if (got.workType.length && !tvs(n, 'workType').length) { setTags(n, 'workType', got.workType); sugs.add('workType'); }
      // what it names becomes cards at once, each in its own section: company, its location, the person, the job site
      const made = [];
      for (const rel of ['company', 'location']) { const name = got[rel]; if (!name || rels(n, rel).length) continue; const [id, isNew] = cardFor(rel, name, n); setRels(n, rel, [id]); sugs.add(rel); if (isNew) made.push(name); }
      const src = !rels(n, 'source').length && sourceByUrl(url || tv(n, 'postingUrl'), text, n);
      if (src) { setRels(n, 'source', [src]); sugs.add('source'); }
      const eng = engineOf(url || tv(n, 'postingUrl'), text);
      if (eng && !rels(n, 'source').length) { const [id, isNew] = cardFor('source', eng, n); setRels(n, 'source', [id]); sugs.add('source'); if (isNew) made.push(eng); const sc = S().notes.get(id); if (url && sc && !pairs(sc, 'website').length) addVals(sc, 'website', [new URL(url).origin], 'website'); }
      let who = null;
      if (got.contact) { const [id, isNew] = cardFor('contact', got.contact, n); setRels(n, 'contact', [...new Set([...rels(n, 'contact'), id])]); sugs.add('contact'); who = S().notes.get(id); if (isNew) made.push(got.contact); }
      // phones and emails go on the person named, else on the company
      const to = who || (rels(n, 'company')[0] && S().notes.get(rels(n, 'company')[0]));
      if (to) { addVals(to, 'phone', got.phones, who ? 'work' : 'main'); addVals(to, 'email', got.emails, who ? 'work' : 'HR'); }
      if (made.length) M().drawTree();
      setTags(n, 'jobSug', [...sugs]); autoTitle(n); save(n);
      back.hidden = true; regroup(n); M().drawTree(); moved(n);
      M().toast((made.length ? `Cards made: ${made.join(', ')}. ` : '') + (sugs.size ? 'Copy kept. What was read from it is marked yellow: check it.' : 'Copy kept.'), 6000);
    });
    back.hidden = false; setTimeout(() => $('#jcBox').focus(), 30);
  }
  function closeDialog(n) {
    const back = $('#dialog'), d = back.firstElementChild;
    d.innerHTML = `<header>⛔ Close this job</header><div class="body"><p>Why is it closed? It moves to Passed, and you can reopen it.</p>
      <div class="jc-why">${WHY.map(([w, t], i) => `<label title="${esc(t)}"><input type="radio" name="jcWhy" value="${esc(w)}"${i === 0 ? ' checked' : ''}> ${esc(w)}</label>`).join('')}</div>
      <label class="jc-f"><span>Date</span><input type="date" id="jcWhen" value="${today()}"></label></div><footer></footer>`;
    const foot = d.querySelector('footer');
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'mc-btn ' + cls; b.textContent = label; b.onclick = fn; foot.append(b); };
    btn('Cancel', '', () => { back.hidden = true; });
    btn('Close it', 'mc-primary', () => { setTag(n, 'closedWhy', d.querySelector('[name=jcWhy]:checked').value); setTag(n, 'closedDate', $('#jcWhen').value); moveTo(n, 'passed'); save(n); back.hidden = true; moved(n); M().toast('In Passed now.'); });
    back.hidden = false;
  }

  function mount(el) {
    el.addEventListener('input', onInput); el.addEventListener('change', onInput);
    el.addEventListener('click', onClick);
    el.addEventListener('focusin', (e) => { if (e.target.dataset.rel) showMatches(e.target); });
    el.addEventListener('keydown', (e) => {
      if (!e.target.dataset.rel) return;
      if (e.key === 'Escape') return hideMatches();
      if (e.key === 'Enter') { e.preventDefault(); const first = dd && dd.querySelector('[data-pick]'); if (first) pick(first, e.target); }
    });
    document.addEventListener('mousedown', (e) => { if (dd && !e.target.closest('.jc-dd') && !e.target.closest('[data-rel]')) hideMatches(); });
  }

  window.MCJob = { ensure, open, newOpportunity, newGig, draw, mount, readPosting, parseResume, docxText, bringInResume: resumeDialog, isJobTag: (k) => TAGS.has(k), shows: (n) => !!(n && (['opportunity', 'gig'].includes(tv(n, 'jobCard')) || ['person', 'company', 'location', 'source'].includes(tv(n, 'jobRef')) || ['opportunities', 'pursuing', 'passed', 'history', 'gigs', 'people', 'companies', 'sources', 'resume'].includes(tv(n, 'jobPart')) || has(n, 'jobGroup'))) };
})();
