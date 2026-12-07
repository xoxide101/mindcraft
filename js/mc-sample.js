/* MindCraft sample forest: made-up content to see the look and feel (nothing personal).
   MCSample.plant() adds it beside whatever is already there and reloads the page. */
(function () {
  'use strict';
  const P = (...t) => t.map((x) => `<p>${x}</p>`).join('');
  const UL = (...t) => `<ul>${t.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const TODO = (...t) => `<ul class="todo-list">${t.map(([done, x]) => `<li><label class="todo-list__label"><input type="checkbox" ${done ? 'checked' : ''} disabled> ${x}</label></li>`).join('')}</ul>`;

  function plant(S) {
    const tops = () => S.kidsOf('root').map((b) => S.notes.get(b.note));
    const tag = (n, k) => (n.tags || []).find((t) => t.name === k);
    let me = tops().find((n) => n && tag(n, 'tree') && tag(n, 'tree').value === 'person');
    const ids = {};
    const link = (key, text) => `<a href="#n=${ids[key]}" class="mc-link">${text}</a>`;
    // n(parent, key, title, html, tags): one note; html may be a function so links can point at notes made earlier
    const n = (parent, key, title, html, tags) => {
      const note = S.newNote({ title, html: typeof html === 'function' ? html() : html || '', tags: (tags || []).map((t) => (typeof t === 'string' ? { name: t, value: '' } : t)) });
      S.place(note.id, parent); if (key) ids[key] = note.id; return note.id;
    };
    if (!me) { me = S.newNote({ title: 'Me', tags: [{ name: 'tree', value: 'person' }] }); S.place(me.id, 'root', 10); }
    const M = me.id;

    // ---- my tree
    const home = n(M, 'home', 'Home', P('The house, the yard, and what needs doing.'));
    n(home, 'garden', 'Garden', P('Raised beds along the south fence. Tomatoes did best by the wall, where the bricks keep the heat.') + UL('Tomatoes: 4 plants, staked', 'Beans: climbing, on the trellis', 'Herbs: basil, thyme, chives'), ['outdoors', { name: 'season', value: 'spring' }]);
    n(home, 'repairs', 'Repairs', TODO([1, 'Fix the back gate latch'], [0, 'Re-caulk the bathroom window'], [0, 'Gutter on the north side']), ['todo']);
    n(home, null, 'Paint colours', P('Living room: warm grey. Hall: off-white. Keep the sample cards in the drawer.'));
    const proj = n(M, 'proj', 'Projects', P('Things I am building.'));
    n(proj, 'mind', 'Mind map app', () => P('A notes app where every person is a tree and the trees touch where they share notes.', `Started from ideas in the ${link('garden', 'garden')} of thoughts: things grow, get pruned, get grafted.`) + TODO([1, 'Outline view'], [1, 'Grown tree view'], [0, 'Shared forest on the server']), ['idea']);
    n(proj, null, 'Workbench', P('Pegboard on the left wall, drawers under the bench. Small parts in the clear boxes.'));
    const read = n(M, 'read', 'Reading', P('Notes on what I read.'));
    n(read, null, 'On memory', P('Memory keeps the story, not the facts: we rebuild it each time we remember.'), ['quote']);
    n(read, null, 'On habits', P('Small, often, and easy to start beats big and rare.'), ['quote']);
    // journal (Trilium-style day notes)
    const d = new Date(); const y = String(d.getFullYear()), m = String(d.getMonth() + 1).padStart(2, '0');
    const j = n(M, null, 'Journal', '', [{ name: 'calendarRoot', value: '' }]);
    const yr = n(j, null, y, '', [{ name: 'yearNote', value: y }]);
    const mo = n(yr, null, `${m} - ${d.toLocaleDateString(undefined, { month: 'long' })}`, '', [{ name: 'monthNote', value: `${y}-${m}` }]);
    for (const [back, text] of [[2, () => P(`Worked in the ${link('garden', 'garden')} all morning. Beans are up.`)], [1, () => P(`Sketched the ${link('mind', 'mind map app')}: trees, bushes, roots.`)], [0, () => P(`Called Sam about the ${link('trip', 'holiday')}.`)]]) {
      const day = new Date(d - back * 864e5); const dd = String(day.getDate()).padStart(2, '0');
      n(mo, null, `${dd} - ${day.toLocaleDateString(undefined, { weekday: 'long' })}`, text, [{ name: 'dateNote', value: `${y}-${m}-${dd}` }]);
    }

    // ---- a tree grown from my roots: Cooking
    const cook = S.newNote({ title: 'Cooking', tags: [{ name: 'tree', value: 'sprout' }], relations: [{ name: 'root', to: M }], html: P('Grown from my roots: everything about food.') });
    S.place(cook.id, 'root', 15);
    const rec = n(cook.id, null, 'Recipes', P('The ones that work.'));
    n(rec, null, 'Tomato soup', () => P(`Uses the tomatoes from the ${link('garden', 'garden')}.`) + UL('1 kg tomatoes, roasted', '1 onion', 'Stock, salt, basil'), ['soup', { name: 'serves', value: '4' }]);
    n(rec, null, 'Bean salad', P('Beans, red onion, lemon, olive oil, parsley.'), ['salad']);
    n(cook.id, null, 'Pantry list', TODO([1, 'Olive oil'], [0, 'Rice'], [0, 'Lentils']), ['todo']);

    // ---- another person, a shared note, and a colony from both roots
    const sam = S.newNote({ title: 'Sam', tags: [{ name: 'tree', value: 'person' }], html: P('Sam’s tree.') });
    S.place(sam.id, 'root', 30);
    n(sam.id, null, 'Running', P('Training for the 10 km in the autumn.') + UL('Tue: intervals', 'Thu: easy', 'Sun: long run'));
    n(sam.id, null, 'Books to lend', UL('The garden year', 'Small engines'));
    const trip = n(sam.id, 'trip', 'Holiday plans', P('Coast, last week of August. Cabin booked, need the car checked.') + TODO([1, 'Book the cabin'], [0, 'Car service'], [0, 'Pack list']), ['shared']);
    S.place(trip, M);   // the same note in both trees: where they touch
    const fam = S.newNote({ title: 'Family', tags: [{ name: 'tree', value: 'colony' }], relations: [{ name: 'root', to: M }, { name: 'root', to: sam.id }], html: P('A colony: grows from both our roots.') });
    S.place(fam.id, 'root', 40);
    n(fam.id, null, 'Birthdays', UL('Mum: 14 March', 'Sam: 2 July', 'Gran: 30 October'));
    n(fam.id, null, 'House rules', P('Shoes off. Last one up turns off the lights.'));
    S.place(ids.garden, fam.id);   // the garden belongs to the family too

    // ---- a bush: a source kept in its own shape
    const bush = S.newNote({ title: 'Sample notebook (Trilium)', tags: [{ name: 'bush', value: 'trilium' }, { name: 'source', value: 'sample' }], html: P('A bush: an outside source, kept in the shape it had there. Right-click a note › Graft into my tree.') });
    S.place(bush.id, 'root', 900);
    const nb = n(bush.id, null, 'Old notebook', '');
    const tips = n(nb, null, 'Tips', P('Loose tips collected over the years.'));
    n(tips, 'sharp', 'Sharpening', P('Hold the angle, not the pressure.'));
    n(tips, null, 'Soldering', P('Heat the joint, not the solder.'));
    const ideas = n(nb, null, 'Ideas box', P('Half-thoughts.'));
    S.place(ids.sharp, ideas, 5, 'see');   // a Trilium clone, with a prefix
    n(ideas, null, 'Rain barrel', P('Catch the roof water for the garden.'));

    S.saveTree();
  }
  window.MCSample = { plant };
})();
