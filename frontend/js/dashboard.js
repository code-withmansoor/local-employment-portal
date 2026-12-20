/* Generic dashboard engine used by every role. Each role defines window.DASH_BUILD(user) in its own dash-*.js file. */
(function () {
  const { api, esc, toast, fmtDate, fmtDateTime, money, badge, chips, spinner, empty, errorBox, pagination, dashPath } = App;
  const view = document.getElementById('view'), side = document.getElementById('side');
  let user, cfg, current, unread = 0;

  // ---------- small UI helpers ----------
  const getv = (row, g) => typeof g === 'function' ? g(row) : String(g).split('.').reduce((o, k) => (o == null ? o : o[k]), row);
  function cell(col, row) {
    const v = getv(row, col[1]), f = col[2];
    if (f === 'date') return esc(fmtDate(v)); if (f === 'datetime') return esc(fmtDateTime(v)); if (f === 'badge') return badge(v == null ? '-' : v);
    if (f === 'money') return esc(money(v)); if (f === 'chips') return chips(v); if (f === 'html') return v == null ? '' : v;
    if (f === 'bool') return v ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-dash-circle text-muted"></i>';
    return esc(v == null || v === '' ? '-' : v);
  }
  function showModal(title, body, opts = {}) {
    const m = document.createElement('div'); m.className = 'modal fade';
    m.innerHTML = '<div class="modal-dialog ' + (opts.size || '') + ' modal-dialog-scrollable"><div class="modal-content"><div class="modal-header"><h5 class="modal-title">' + esc(title) + '</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body">' + body + '</div>' + (opts.footer ? '<div class="modal-footer">' + opts.footer + '</div>' : '') + '</div></div>';
    document.body.appendChild(m); const bm = new bootstrap.Modal(m); bm.show(); m.addEventListener('hidden.bs.modal', () => m.remove());
    return { el: m, hide: () => bm.hide() };
  }
  const confirmBox = (msg, label = 'Confirm', cls = 'danger') => new Promise(res => {
    let done = false; const m = showModal('Please confirm', '<p class="mb-0">' + esc(msg) + '</p>', { footer: '<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-' + cls + '" id="cfOk">' + esc(label) + '</button>' });
    m.el.querySelector('#cfOk').onclick = () => { done = true; m.hide(); res(true); }; m.el.addEventListener('hidden.bs.modal', () => { if (!done) res(false); });
  });

  // ---------- forms ----------
  const toLocalInput = (v) => { if (!v) return ''; const d = new Date(v); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  function fieldHtml(f, val, prefix = '') {
    const id = prefix + f.name, col = f.col || 6, req = f.required ? ' required' : '', lab = '<label class="form-label small mb-1" for="' + id + '">' + esc(f.label) + (f.required ? ' <span class="text-danger">*</span>' : '') + '</label>';
    let input;
    if (f.type === 'textarea') input = '<textarea class="form-control" id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 4) + '"' + req + '>' + esc(val) + '</textarea>';
    else if (f.type === 'select') input = '<select class="form-select" id="' + id + '" name="' + f.name + '"' + req + '>' + f.options.map(o => { o = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
    else if (f.type === 'checkbox') return '<div class="col-md-' + col + '"><div class="form-check mt-4"><input class="form-check-input" type="checkbox" id="' + id + '" name="' + f.name + '"' + (val ? ' checked' : '') + '><label class="form-check-label" for="' + id + '">' + esc(f.label) + '</label></div></div>';
    else if (f.type === 'education') {
      const list = Array.isArray(val) ? val : []; let h = '<div class="col-12">' + lab;
      for (let i = 0; i < 3; i++) { const e = list[i] || {}; h += '<div class="row g-2 mb-2" data-edu="' + i + '"><div class="col-4"><input class="form-control form-control-sm" placeholder="Degree / course" name="edu_degree_' + i + '" value="' + esc(e.degree) + '"></div>' +
        '<div class="col-5"><input class="form-control form-control-sm" placeholder="Institution" name="edu_inst_' + i + '" value="' + esc(e.institution) + '"></div><div class="col-3"><input type="number" class="form-control form-control-sm" placeholder="Year" name="edu_year_' + i + '" value="' + esc(e.year) + '"></div></div>'; }
      return h + '</div>';
    } else {
      let v = val; const t = f.type === 'datetime' ? 'datetime-local' : (f.type || 'text');
      if (f.type === 'date' && v) v = String(v).slice(0, 10); if (f.type === 'datetime') v = toLocalInput(v); if (f.type === 'tags' && Array.isArray(v)) v = v.join(', ');
      input = '<input class="form-control" id="' + id + '" name="' + f.name + '" type="' + (f.type === 'tags' ? 'text' : t) + '" value="' + esc(v) + '"' + (f.type === 'number' ? ' min="0" step="any"' : '') + (f.type === 'password' ? ' autocomplete="new-password" minlength="8"' : '') + req + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>';
    }
    return '<div class="col-md-' + col + '">' + lab + input + (f.help ? '<div class="form-text">' + esc(f.help) + '</div>' : '') + '</div>';
  }
  function formHtml(fields, values) { return '<div class="row g-3">' + fields.map(f => fieldHtml(f, f.value !== undefined && (!values || values[f.name] === undefined) ? f.value : (values || {})[f.name], '')).join('') + '</div>'; }
  function collect(form, fields) {
    const out = {};
    for (const f of fields) {
      if (f.type === 'checkbox') { out[f.name] = form.elements[f.name].checked; continue; }
      if (f.type === 'education') { out[f.name] = [0, 1, 2].map(i => ({ degree: form.elements['edu_degree_' + i].value.trim(), institution: form.elements['edu_inst_' + i].value.trim(), year: Number(form.elements['edu_year_' + i].value) || undefined })).filter(e => e.degree || e.institution); continue; }
      let v = form.elements[f.name].value;
      if (f.type === 'datetime' && v) v = new Date(v).toISOString();
      if (v === '' && ['select', 'number', 'date', 'datetime'].includes(f.type)) continue;
      out[f.name] = v;
    }
    return out;
  }
  const formModal = (o) => new Promise(res => {
    let done = false; const m = showModal(o.title, '<form id="fm">' + formHtml(o.fields, o.values) + '</form>', { size: o.size || 'modal-lg', footer: '<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="fmOk">' + esc(o.submitLabel || 'Save') + '</button>' });
    const form = m.el.querySelector('#fm');
    m.el.querySelector('#fmOk').onclick = () => { if (!form.reportValidity()) return; done = true; m.hide(); res(collect(form, o.fields)); };
    form.addEventListener('submit', e => { e.preventDefault(); m.el.querySelector('#fmOk').click(); });
    m.el.addEventListener('hidden.bs.modal', () => { if (!done) res(null); });
  });
  const ctx = { api, toast, esc, App, formModal, confirmBox, showModal, reload: () => route(), get user() { return user; } };

  // ---------- table ----------
  function renderTable(el, v, rows) {
    const cols = v.columns, actions = v.actions || [];
    let q = '', fval = '', page = 1;
    const per = 10, texts = rows.map(r => cols.map(c => String(getv(r, c[1]) ?? '')).join(' ').toLowerCase());
    el.innerHTML = '<div class="d-flex flex-wrap gap-2 p-3 border-bottom"><input type="search" class="form-control form-control-sm w-auto flex-grow-1" style="max-width:280px" placeholder="Search..." id="tq">' +
      (v.filter ? '<select class="form-select form-select-sm w-auto" id="tf"><option value="">' + esc(v.filter.label) + ': all</option>' + v.filter.options.map(o => '<option>' + esc(o) + '</option>').join('') + '</select>' : '') +
      '<span class="ms-auto small text-muted align-self-center" id="tc"></span></div><div class="table-responsive"><table class="table table-hover align-middle"><thead><tr>' +
      cols.map(c => '<th>' + esc(c[0]) + '</th>').join('') + (actions.length ? '<th class="text-end">Actions</th>' : '') + '</tr></thead><tbody id="tb"></tbody></table></div><div class="p-3" id="tp"></div>';
    function draw() {
      const idx = rows.map((r, i) => i).filter(i => (!q || texts[i].includes(q)) && (!fval || String(getv(rows[i], v.filter.key)) === fval));
      const pages = Math.max(Math.ceil(idx.length / per), 1); if (page > pages) page = pages;
      const slice = idx.slice((page - 1) * per, page * per);
      el.querySelector('#tc').textContent = idx.length + ' record' + (idx.length === 1 ? '' : 's');
      el.querySelector('#tb').innerHTML = slice.length ? slice.map(i => '<tr>' + cols.map(c => '<td>' + cell(c, rows[i]) + '</td>').join('') +
        (actions.length ? '<td class="text-end text-nowrap">' + actions.map((a, ai) => (!a.show || a.show(rows[i])) ? '<button class="btn btn-sm btn-outline-' + (a.cls || 'secondary') + ' act-btn ms-1" data-r="' + i + '" data-a="' + ai + '" title="' + esc(a.label) + '"><i class="bi bi-' + a.icon + '"></i>' + (a.text ? ' ' + esc(a.text) : '') + '</button>' : '').join('') + '</td>' : '') + '</tr>').join('')
        : '<tr><td colspan="' + (cols.length + 1) + '">' + empty(v.emptyText || 'No records found.') + '</td></tr>';
      pagination(el.querySelector('#tp'), page, pages, (n) => { page = n; draw(); });
    }
    el.querySelector('#tq').addEventListener('input', e => { q = e.target.value.toLowerCase(); page = 1; draw(); });
    const tf = el.querySelector('#tf'); if (tf) tf.addEventListener('change', e => { fval = e.target.value; page = 1; draw(); });
    el.querySelector('#tb').addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-a]'); if (!b) return; const a = actions[b.dataset.a], row = rows[b.dataset.r];
      b.disabled = true; try { await a.run(row, ctx); } catch (err) { toast(err.message, 'error'); } finally { b.disabled = false; }
    });
    draw();
  }

  // ---------- view types ----------
  const T = {
    async stats(v, el) {
      const d = await api(v.endpoint);
      let h = '';
      if (d.verification && d.verification !== 'verified') h += '<div class="alert alert-' + (d.verification === 'rejected' ? 'danger' : 'warning') + '"><i class="bi bi-shield-exclamation me-1"></i><strong>Verification ' + esc(d.verification) + '.</strong> ' + (d.verification === 'pending' ? 'Your postings are saved but will not be public until the administrator verifies your registration.' : 'The administrator rejected your verification. Update your profile and contact support.') + '</div>';
      else if (d.verification === 'verified') h += '<div class="alert alert-success py-2"><i class="bi bi-patch-check-fill me-1"></i>Your organisation is verified.</div>';
      const s = d.stats; h += '<div class="row g-3">' + v.cards.map(c => '<div class="col-sm-6 col-xl-4"><div class="stat-card"><div class="stat-icon"><i class="bi bi-' + c[2] + '"></i></div><div><div class="stat-num">' + esc(s[c[0]] ?? 0) + '</div><div class="stat-label">' + esc(c[1]) + '</div></div></div></div>').join('') + '</div>';
      if (v.extra) h += v.extra(d);
      el.innerHTML = h;
    },
    async table(v, el) {
      const d = await api(v.endpoint); const rows = d.items;
      const box = document.createElement('div'); box.className = 'table-card';
      if (v.canCreate) { const bar = document.createElement('div'); bar.className = 'mb-3 text-end'; bar.innerHTML = '<button class="btn btn-primary" id="addBtn"><i class="bi bi-plus-lg"></i> ' + esc(v.addLabel || 'Add new') + '</button>'; el.appendChild(bar);
        bar.querySelector('#addBtn').onclick = async () => { const vals = await formModal({ title: v.addLabel || 'Add new', fields: v.fields }); if (!vals) return; try { const r = await api(v.endpoint, { method: 'POST', body: vals }); toast(r.message || 'Saved.'); if (v.afterCreate) v.afterCreate(r, ctx); else route(); } catch (e) { toast(e.message, 'error'); } }; }
      const actions = (v.actions || []).slice();
      if (v.fields && v.canEdit !== false && v.crud) actions.unshift({ icon: 'pencil', label: 'Edit', cls: 'primary', run: async (row) => { const vals = await formModal({ title: 'Edit', fields: v.fields, values: row }); if (!vals) return;
        const r = await api(v.endpoint + '/' + row._id, { method: 'PUT', body: vals }); toast(r.message || 'Updated.'); route(); } });
      if (v.crud && v.canDelete !== false) actions.push({ icon: 'trash', label: 'Delete', cls: 'danger', run: async (row) => { if (!(await confirmBox('Delete "' + (row.title || row.name) + '"? This cannot be undone.'))) return; const r = await api(v.endpoint + '/' + row._id, { method: 'DELETE' }); toast(r.message); route(); } });
      el.appendChild(box); renderTable(box, { ...v, actions }, rows);
    },
    async profile(v, el) {
      const d = await api(v.endpoint), data = d[v.key];
      let h = '<div class="card-soft p-4">';
      if (v.logo) h += '<div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">' + App.logo(data, true) + '<div><div class="fw-semibold mb-1">' + esc(data.name) + ' ' + (data.verification ? badge(data.verification) : '') + '</div><input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp" class="form-control form-control-sm mb-1"><button class="btn btn-sm btn-outline-primary" id="logoBtn"><i class="bi bi-upload"></i> Upload logo</button> <span class="small text-muted">PNG/JPG/WEBP, max 1 MB</span></div></div>'; 
      h += '<form id="pf">' + formHtml(v.fields, data) + '<div class="mt-3"><button class="btn btn-primary">Save changes</button></div></form></div>'; el.innerHTML = h;
      el.querySelector('#pf').addEventListener('submit', async (e) => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { const r = await api(v.endpoint, { method: 'PUT', body: collect(e.target, v.fields) }); toast(r.message || 'Saved.'); if (v.reloadUser) { location.reload(); } } catch (err) { toast(err.message, 'error'); } finally { b.disabled = false; } });
      const lb = el.querySelector('#logoBtn'); if (lb) lb.onclick = async () => { const f = el.querySelector('#logoFile').files[0]; if (!f) return toast('Choose an image first.', 'warning'); const fd = new FormData(); fd.append('logo', f);
        try { toast((await api(v.logo, { method: 'POST', body: fd })).message); route(); } catch (e) { toast(e.message, 'error'); } };
    },
    async form(v, el) {
      el.innerHTML = '<div class="card-soft p-4" style="max-width:640px"><form id="pf">' + formHtml(v.fields, {}) + '<div class="mt-3"><button class="btn btn-primary">' + esc(v.submitLabel || 'Save') + '</button></div></form></div>';
      el.querySelector('#pf').addEventListener('submit', async (e) => { e.preventDefault(); const b = e.submitter; b.disabled = true;
        try { const r = await api(v.endpoint, { method: v.method || 'POST', body: collect(e.target, v.fields) }); toast(r.message || 'Saved.'); e.target.reset(); } catch (err) { toast(err.message, 'error'); } finally { b.disabled = false; } });
    },
    async notifications(v, el) {
      const d = await api('/notifications');
      el.innerHTML = '<div class="d-flex justify-content-between mb-3"><span class="text-muted">' + d.unread + ' unread</span><button class="btn btn-sm btn-outline-primary" id="readAll"' + (d.unread ? '' : ' disabled') + '>Mark all as read</button></div>' +
        (d.items.length ? '<div class="list-group">' + d.items.map(n => '<div class="list-group-item' + (n.read ? '' : ' list-group-item-primary') + '"><div class="d-flex justify-content-between"><strong>' + esc(n.title) + '</strong><small class="text-muted">' + esc(fmtDateTime(n.createdAt)) + '</small></div><div>' + esc(n.message) + '</div></div>').join('') + '</div>' : empty('No notifications yet.', 'bell'));
      const ra = el.querySelector('#readAll'); if (ra) ra.onclick = async () => { await api('/notifications/read-all', { method: 'PATCH' }); route(); refreshUnread(); };
    },
    async custom(v, el) { await v.render(el, ctx); }
  };

  // ---------- shell + routing ----------
  function renderShell() {
    side.innerHTML = '<a class="brand" href="/"><i class="bi bi-briefcase-fill me-1"></i> ' + esc(cfg.brand) + '</a><nav class="nav flex-column py-2">' +
      cfg.menu.map(m => m.link ? '<a class="nav-link" href="' + m.link + '"><i class="bi bi-' + m.icon + '"></i>' + esc(m.label) + '</a>' :
        '<a class="nav-link" href="#' + m.id + '" data-id="' + m.id + '"><i class="bi bi-' + m.icon + '"></i><span>' + esc(m.label) + '</span>' + (m.id === 'notifications' ? '<span class="badge text-bg-danger ms-auto d-none" id="unreadBadge"></span>' : '') + '</a>').join('') +
      '</nav><div class="mt-auto p-3 small border-top border-secondary"><a class="text-decoration-none text-light" href="/"><i class="bi bi-globe me-1"></i> View website</a></div>';
    document.getElementById('who').innerHTML = '<span class="text-muted me-2 d-none d-sm-inline">' + esc(user.name) + ' <span class="badge text-bg-light border">' + esc(cfg.roleLabel) + '</span></span>';
    document.getElementById('toggleSide').onclick = () => side.classList.toggle('open');
    const logoutBtn = document.getElementById('logoutBtn');
    logoutBtn.onclick = async () => {
      logoutBtn.disabled = true;
      try { await api('/auth/logout', { method: 'POST' }); location.href = '/login.html'; }
      catch (err) { toast(err.message, 'error'); logoutBtn.disabled = false; }
    };
    side.addEventListener('click', (e) => { if (e.target.closest('a[data-id]')) side.classList.remove('open'); });
  }
  async function refreshUnread() {
    try { unread = (await api('/notifications')).unread; } catch (e) { return; }
    const b = document.getElementById('unreadBadge'); if (b) { b.textContent = unread; b.classList.toggle('d-none', !unread); }
  }
  async function route() {
    const id = (location.hash || '#' + cfg.menu.find(m => !m.link).id).slice(1);
    const v = cfg.menu.find(m => m.id === id) || cfg.menu.find(m => !m.link);
    side.querySelectorAll('a[data-id]').forEach(a => a.classList.toggle('active', a.dataset.id === v.id));
    document.title = v.label + ' | ' + cfg.brand;
    view.innerHTML = '<h1 class="h4 mb-3">' + esc(v.label) + '</h1>' + (v.help ? '<p class="text-muted">' + esc(v.help) + '</p>' : '') + '<div id="vbody">' + spinner() + '</div>';
    const body = view.querySelector('#vbody'); current = v.id;
    try { body.innerHTML = ''; await T[v.type](v, body); if (v.id === 'notifications') refreshUnread(); }
    catch (e) { if (current !== v.id) return; if (e.status === 401) return (location.href = '/login.html'); body.innerHTML = errorBox(e.message); }
  }

  (async function init() {
    user = await App.getUser();
    if (!user) return (location.href = '/login.html?next=' + encodeURIComponent(location.pathname));
    if (!document.body.dataset.roles.split(',').includes(user.role)) return (location.href = dashPath(user.role));
    cfg = window.DASH_BUILD(user); renderShell(); refreshUnread();
    window.addEventListener('hashchange', route);
    if (user.mustChangePassword && cfg.menu.find(m => m.id === 'settings')) { location.hash = '#settings'; toast('Please change your temporary password.', 'warning'); }
    route();
  })();
})();
