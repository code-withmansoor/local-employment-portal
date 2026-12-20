/* Generic search/filter/sort/paginate page. The page type comes from <body data-listing="..."> */
(function () {
  const { api, esc, spinner, empty, errorBox, pagination, qs } = App;
  const kind = document.body.dataset.listing;
  const sel = (name, label, opts) => ({ name, label, type: 'select', options: opts });
  const CFG = {
    jobs: { url: '/public/jobs', card: 'job', noun: 'job', sorts: [['latest', 'Newest'], ['salary', 'Highest salary'], ['deadline', 'Closing soon'], ['title', 'Title A-Z']],
      fields: [{ name: 'q', label: 'Keyword' }, { name: 'location', label: 'Location' }, { name: 'skills', label: 'Skills (comma separated)' }, { name: 'category', label: 'Category', type: 'select', dyn: '/public/categories?type=job' },
        sel('type', 'Job type', [['', 'Any'], ['full-time', 'Full-time'], ['part-time', 'Part-time'], ['contract', 'Contract'], ['remote', 'Remote'], ['apprenticeship', 'Apprenticeship']]),
        { name: 'qualification', label: 'Qualification' }, sel('experience', 'My experience', [['', 'Any'], ['0', 'Fresher (0 yrs)'], ['1', 'Up to 1 year'], ['2', 'Up to 2 years'], ['5', 'Up to 5 years']]),
        { name: 'minSalary', label: 'Min salary (\u20B9/month)', type: 'number' }, { name: 'maxSalary', label: 'Max salary (\u20B9/month)', type: 'number' }] },
    internships: { url: '/public/internships', card: 'internship', noun: 'internship', sorts: [['latest', 'Newest'], ['stipend', 'Highest stipend'], ['deadline', 'Closing soon']],
      fields: [{ name: 'q', label: 'Keyword' }, { name: 'location', label: 'Location' }, { name: 'skills', label: 'Skills' }, { name: 'minStipend', label: 'Min stipend (\u20B9)', type: 'number' }] },
    training: { url: '/public/training', card: 'training', noun: 'program', sorts: [['latest', 'Newest'], ['fee', 'Lowest fee'], ['deadline', 'Registration closing soon']],
      fields: [{ name: 'q', label: 'Keyword' }, { name: 'location', label: 'Location' },
        sel('programType', 'Program type', [['', 'Any'], ['vocational', 'Vocational'], ['skill-development', 'Skill development'], ['technical', 'Technical']]), sel('fee', 'Fees', [['', 'Free & paid'], ['free', 'Free only'], ['paid', 'Paid only']])] },
    campus: { url: '/public/campus', card: 'campus', noun: 'drive', sorts: [['date', 'Drive date'], ['latest', 'Newest']], fields: [{ name: 'q', label: 'Company / college / title' }] },
    companies: { url: '/public/companies', card: 'company', noun: 'company', sorts: [['name', 'Name A-Z'], ['latest', 'Newest']],
      fields: [{ name: 'q', label: 'Company name' }, { name: 'industry', label: 'Industry' }, { name: 'location', label: 'Location' }] }
  }[kind];
  const form = document.getElementById('filters'), results = document.getElementById('results');
  let state = { page: 1, sort: CFG.sorts[0][0] };

  async function buildFields() {
    let h = '';
    for (const f of CFG.fields) {
      let opts = f.options;
      if (f.dyn) { try { opts = [['', 'Any']].concat((await api(f.dyn)).items.map(c => [c.name, c.name])); } catch (e) { opts = [['', 'Any']]; } }
      h += '<div class="mb-2"><label class="form-label small mb-1">' + esc(f.label) + '</label>' + (f.type === 'select'
        ? '<select class="form-select form-select-sm" name="' + f.name + '">' + opts.map(o => '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>').join('') + '</select>'
        : '<input class="form-control form-control-sm" name="' + f.name + '" type="' + (f.type || 'text') + '" min="0">') + '</div>';
    }
    document.getElementById('filterFields').innerHTML = h;
    CFG.fields.forEach(f => { const v = qs(f.name); if (v && form.elements[f.name]) form.elements[f.name].value = v; });
    document.getElementById('sortBox').innerHTML = '<select class="form-select form-select-sm" id="sortSel">' + CFG.sorts.map(s => '<option value="' + s[0] + '">Sort: ' + s[1] + '</option>').join('') + '</select>';
    document.getElementById('sortSel').addEventListener('change', e => { state.sort = e.target.value; state.page = 1; load(); });
  }
  async function load() {
    results.innerHTML = '<div class="col-12">' + spinner() + '</div>';
    const p = new URLSearchParams(); new FormData(form).forEach((v, k) => { if (String(v).trim()) p.set(k, String(v).trim()); });
    p.set('page', state.page); p.set('sort', state.sort); p.set('limit', 9);
    try {
      const d = await api(CFG.url + '?' + p.toString());
      document.getElementById('resultCount').textContent = d.total + ' ' + CFG.noun + (d.total === 1 ? '' : 's') + ' found';
      results.innerHTML = d.items.length ? d.items.map(Cards[CFG.card]).join('') : '<div class="col-12">' + empty('No ' + CFG.noun + 's match your search. Try changing the filters.', 'search') + '</div>';
      pagination(document.getElementById('pager'), d.page, d.pages, (n) => { state.page = n; load(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    } catch (e) { results.innerHTML = '<div class="col-12">' + errorBox(e.message) + '</div>'; }
  }
  form.addEventListener('submit', e => { e.preventDefault(); state.page = 1; load(); });
  form.addEventListener('reset', () => setTimeout(() => { state.page = 1; load(); }));
  buildFields().then(load);
})();
