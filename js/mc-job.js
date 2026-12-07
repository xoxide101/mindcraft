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
    'postingUrl', 'dateFound', 'dateApplied', 'appliedHow', 'account', 'nextStep', 'followUp', 'rating', 'closedWhy', 'closedDate', 'startDate', 'postingCopy', 'interview', 'ivDate', 'ivKind', 'ivWho', 'ivHow', 'jobAutoTitle']);

  // ---------------------------------------------------------------- the branch
  const PARTS = [
    ['history', '📜', 'Job History', 'Every job you have held, oldest to newest, with the details a résumé is built from'],
    ['opportunities', '🌱', 'Opportunities', 'Jobs you found or saved: not applied yet'],
    ['pursuing', '🎯', 'Pursuing prospects', 'Jobs you applied to and are working on: interviews, follow-ups'],
    ['passed', '⛔', 'Passed', 'Closed without a job: you passed, they passed, no reply, posting pulled'],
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
      s.place(n.id, jb.id, i * 10);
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

  // where an opportunity sits is its state: move its branch inside the Job Branch
  function moveTo(n, key) {
    const to = part(key); if (!to) return;
    const parts = new Set(PARTS.map(([k]) => (part(k) || {}).id));
    const b = S().placesOf(n.id).find((x) => parts.has(x.parent));
    if (b) { if (b.parent === to.id) return; b.parent = to.id; b.pos = -Date.now() / 1000; } else S().place(n.id, to.id, -Date.now() / 1000);
    S().saveTree(); M().drawTree();
  }
  const partOf = (n) => { const parts = new Map(PARTS.map(([k]) => [(part(k) || {}).id, k])); const b = S().placesOf(n.id).find((x) => parts.has(x.parent)); return b ? parts.get(b.parent) : ''; };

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
    return out;
  }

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
    return `<div class="jc-f jc-pick${pend ? ' sug' : ''}" title="${esc(tip)}"><span>${label}</span><div class="jc-pickbox">${chips}${multi || !ids.length ? `<input data-rel="${rel}" placeholder="${multi && ids.length ? '＋ another' : 'type to find or add…'}" value="${esc(pend)}" autocomplete="off">` : ''}</div></div>`;
  }
  const pending = {};   // names read from a posting, waiting in their box until you pick or add the card

  function draw(n, el) {
    host = el; curId = n.id;
    if (tv(n, 'jobPart')) return drawPart(n, el);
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

  function drawPart(n, el) {
    const key = tv(n, 'jobPart');
    const kids = S().kidsOf(n.id).map((b) => S().notes.get(b.note)).filter((x) => x && !x.trashed);
    const jobs = kids.filter((x) => tv(x, 'jobCard') === 'opportunity');
    if (!['opportunities', 'pursuing', 'passed', 'history'].includes(key)) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const comp = (x) => rels(x, 'company').map((id) => M().titleOf(id)).join(', ');
    const row = (x) => `<tr><td><a data-open="${x.id}" title="Open this job">${esc(tv(x, 'jobTitle') || x.title || 'Untitled')}</a></td><td>${esc(comp(x))}</td><td>${esc(key === 'passed' ? tv(x, 'closedWhy') : key === 'history' ? tv(x, 'startDate') : (STAGES.find(([v]) => v === tv(x, 'stage')) || [, ''])[1])}</td><td>${esc(key === 'passed' ? tv(x, 'closedDate') : tv(x, 'followUp') || tv(x, 'dateApplied') || tv(x, 'dateFound'))}</td></tr>`;
    const head = key === 'passed' ? ['Job', 'Company', 'Why', 'Closed'] : key === 'history' ? ['Job', 'Company', 'Started', ''] : ['Job', 'Company', 'Stage', key === 'pursuing' ? 'Follow up / applied' : 'Found'];
    el.innerHTML = `<div class="jc jc-list">
      <div class="jc-row">${key === 'opportunities' || key === 'pursuing' ? '<button class="mc-btn mc-primary" data-a="new" title="Start a card for a job you found: paste the posting, fill the rest as you go">＋ New opportunity</button>' : ''}<span class="jc-hint">${jobs.length} job${jobs.length === 1 ? '' : 's'} here</span></div>
      ${jobs.length ? `<table class="jc-tab"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${jobs.map(row).join('')}</tbody></table>` : ''}
    </div>`;
  }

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
    if (t.dataset.t) { setTag(n, t.dataset.t, t.value.trim()); confirm(n, t.dataset.t); if (t.dataset.t.startsWith('pay')) confirm(n, 'payFrom'); t.closest('.jc-f')?.classList.remove('sug'); if (t.dataset.t === 'jobTitle') autoTitle(n); clearTimeout(onInput.t); onInput.t = setTimeout(() => save(n), 400); if (t.dataset.t === 'postingUrl' && e.type === 'change') redraw(); return; }
    if (t.dataset.multi) { const vals = [...host.querySelectorAll(`[data-multi="${t.dataset.multi}"]:checked`)].map((x) => x.value); setTags(n, t.dataset.multi, vals); confirm(n, t.dataset.multi); save(n); redraw(); return; }
    if (t.dataset.ivt) { const iv = S().notes.get(t.closest('tr').dataset.iv); setTag(iv, t.dataset.ivt, t.value.trim()); if (t.dataset.ivt === 'ivDate' || t.dataset.ivt === 'ivKind') iv.title = `Interview · ${tv(iv, 'ivDate')}${tv(iv, 'ivKind') ? ' · ' + tv(iv, 'ivKind') : ''}`; clearTimeout(onInput.i); onInput.i = setTimeout(() => save(iv), 400); return; }
    if (t.dataset.rel) showMatches(t);
  }
  // it moved in the tree: open it where it is now, so the crumbs and the outline follow
  function moved(n) { const b = S().placesOf(n.id).find((x) => PARTS.some(([k]) => (part(k) || {}).id === x.parent)); M().flushEdit(); if (b) M().openBranch(b.id); else redraw(); }
  function redraw() { const n = cur(); if (n && host) { const y = host.closest('.mc-view')?.scrollTop; draw(n, host); if (y != null) host.closest('.mc-view').scrollTop = y; } }

  function onClick(e) {
    const n = cur(); if (!n) return;
    const a = e.target.closest('[data-a],[data-stage],[data-open],[data-unrel],[data-rate],[data-pick]');
    if (!a) { if (!e.target.closest('.jc-dd, [data-rel]')) hideMatches(); return; }
    if (a.dataset.open) { e.preventDefault(); M().open(a.dataset.open); return; }
    if (a.dataset.pick) { e.preventDefault(); return pick(a); }
    if (a.dataset.unrel) { setRels(n, a.dataset.unrel, rels(n, a.dataset.unrel).filter((id) => id !== a.dataset.id)); save(n); autoTitle(n); save(n); return redraw(); }
    if (a.dataset.rate) { const r = +a.dataset.rate; setTag(n, 'rating', +tv(n, 'rating') === r ? '' : r); save(n); return redraw(); }
    if (a.dataset.stage) {
      const s = a.dataset.stage; setTag(n, 'stage', s);
      if (['applied', 'interviewing', 'offer'].includes(s)) { if (!tv(n, 'dateApplied')) setTag(n, 'dateApplied', today()); moveTo(n, 'pursuing'); } else moveTo(n, 'opportunities');
      save(n); M().toast(['applied', 'interviewing', 'offer'].includes(s) ? 'In Pursuing prospects now.' : 'In Opportunities.'); return moved(n);
    }
    const act = a.dataset.a;
    if (act === 'new') return newOpportunity();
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
    if (rel === 'company' || rel === 'location') { if (pending[n.id]) delete pending[n.id][rel]; confirm(n, rel); }
    autoTitle(n); save(n); hideMatches(); redraw();
    setTimeout(() => { const i = host.querySelector(`input[data-rel="${rel}"]`); if (i && multi) i.focus(); }, 20);
  }
  function makeRef(rel, text, n) {
    ensure();
    const [folder, icon, what] = REF[rel];
    let parent = part(folder);
    if (rel === 'location') { const c = rels(n, 'company')[0]; if (c) parent = S().notes.get(c); else M().toast('Tip: pick the company first, and its locations go under it.', 4000); }
    const tags = [{ name: 'jobRef', value: what }, { name: 'mcIcon', value: icon }];
    const body = { company: '<p>About this company: what they do, size, what you heard.</p>', location: '<h3>Address</h3><p></p><h3>Phones</h3><p>Main: </p><h3>Emails</h3><p>HR: </p><h3>Hours</h3><p></p><h3>Notes</h3><p></p>', source: '<p>Account used (name only): </p><p>Saved searches / alerts: </p>', resume: '<p>Paste or write this version. Once sent, leave it as it is: make a new version for changes.</p>', cover: '<p></p>', contact: '<p>Role: </p><p>Phone: </p><p>Email: </p>' }[rel] || '';
    const x = S().newNote({ title: text, tags, html: body }); S().place(x.id, parent.id, 99999); S().saveTree(); M().drawTree();
    return x.id;
  }

  // ---------------------------------------------------------------- the paste box and the close box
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
      for (const rel of ['company', 'location']) { const name = got[rel]; if (!name || rels(n, rel).length) continue; const same = refsOf(rel).find((x) => (x.title || '').toLowerCase() === name.toLowerCase()); if (same) setRels(n, rel, [same.id]); else { (pending[n.id] = pending[n.id] || {})[rel] = name; sugs.add(rel); } }
      setTags(n, 'jobSug', [...sugs]); autoTitle(n); save(n);
      back.hidden = true; M().drawTree(); redraw();
      M().toast(sugs.size ? 'Copy kept. Fields found in it are marked yellow: check them.' : 'Copy kept.', 4500);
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

  window.MCJob = { ensure, open, newOpportunity, draw, mount, readPosting, isJobTag: (k) => TAGS.has(k), shows: (n) => !!(n && (tv(n, 'jobCard') === 'opportunity' || ['opportunities', 'pursuing', 'passed', 'history'].includes(tv(n, 'jobPart')))) };
})();
