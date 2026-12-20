/* Shared helpers for every page: API calls, auth state, navbar, footer, toasts, formatting. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(path, opts = {}) {
    const o = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
    if (opts.body instanceof FormData) o.body = opts.body;
    else if (opts.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
    let res;
    try { res = await fetch('/api' + path, o); }
    catch (e) { const err = new Error('Cannot reach the server. Is it running?'); err.status = 0; throw err; }
    let data = {};
    try { data = await res.json(); } catch (e) { /* no body */ }
    if (!res.ok) { const err = new Error(data.message || 'Request failed (' + res.status + ')'); err.status = res.status; throw err; }
    return data;
  }

  let userPromise;
  const getUser = () => userPromise || (userPromise = api('/auth/me').then(d => d.user).catch(() => null));
  const dashPath = (role) => ({ student: '/student/', ceo: '/company/', hr: '/hr/', institute: '/institute/', admin: '/admin/' }[role] || '/');

  function toast(message, type = 'success') {
    let box = document.getElementById('toastBox');
    if (!box) { box = document.createElement('div'); box.id = 'toastBox'; box.className = 'toast-container position-fixed top-0 end-0 p-3'; box.style.zIndex = 2000; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'toast align-items-center text-bg-' + (type === 'error' ? 'danger' : type) + ' border-0'; el.setAttribute('role', 'alert');
    el.innerHTML = '<div class="d-flex"><div class="toast-body">' + esc(message) + '</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>';
    box.appendChild(el); const t = new bootstrap.Toast(el, { delay: 4500 }); t.show(); el.addEventListener('hidden.bs.toast', () => el.remove());
  }

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
  const fmtDateTime = (d) => d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
  const money = (n) => n ? '\u20B9' + Number(n).toLocaleString('en-IN') : 'Free';
  const salary = (a, b) => (a || b) ? '\u20B9' + Number(a || 0).toLocaleString('en-IN') + (b ? ' - \u20B9' + Number(b).toLocaleString('en-IN') : '') + ' / month' : 'Not disclosed';
  const spinner = (msg = 'Loading...') => '<div class="state-box"><div class="spinner-border text-primary mb-2" role="status"></div><div>' + esc(msg) + '</div></div>';
  const empty = (msg = 'Nothing to show yet.', icon = 'inbox') => '<div class="state-box"><i class="bi bi-' + icon + '"></i>' + esc(msg) + '</div>';
  const errorBox = (msg) => '<div class="alert alert-danger m-3"><i class="bi bi-exclamation-triangle me-1"></i>' + esc(msg) + '</div>';
  const logo = (c, big) => {
    const name = (c && c.name) || '?';
    return '<div class="logo-box' + (big ? ' logo-lg' : '') + '">' + (c && c.logo ? '<img src="/uploads/logos/' + esc(c.logo) + '" alt="">' : esc(name.charAt(0).toUpperCase())) + '</div>';
  };
  const COLORS = { applied: 'primary', shortlisted: 'info', interview: 'warning', selected: 'success', rejected: 'danger', pending: 'warning', approved: 'success', verified: 'success',
    active: 'success', closed: 'secondary', draft: 'secondary', open: 'warning', resolved: 'success', dismissed: 'secondary', registered: 'primary', confirmed: 'success', completed: 'info', blocked: 'danger' };
  const badge = (s) => '<span class="badge-soft text-bg-' + (COLORS[s] || 'secondary') + '">' + esc(s) + '</span>';
  const chips = (arr) => (arr || []).map(s => '<span class="chip">' + esc(s) + '</span>').join('');
  const qs = (name) => new URLSearchParams(location.search).get(name);

  async function renderChrome() {
    const nav = document.getElementById('site-nav'), foot = document.getElementById('site-footer');
    const page = location.pathname.split('/').pop() || 'index.html';
    const link = (href, label) => '<li class="nav-item"><a class="nav-link' + (page === href ? ' active' : '') + '" href="/' + href + '">' + label + '</a></li>';
    let settings = { siteName: 'Local Skill & Employment Portal', tagline: '', contactEmail: '', contactPhone: '', address: '' };
    try { settings = (await api('/public/settings')).settings; } catch (e) { /* keep defaults */ }
    document.title = (document.title ? document.title + ' | ' : '') + settings.siteName;
    if (nav) {
      const user = await getUser();
      const right = user
        ? '<a class="btn btn-outline-primary btn-sm me-2" href="' + dashPath(user.role) + '"><i class="bi bi-speedometer2"></i> Dashboard</a><button class="btn btn-light btn-sm" id="navLogout"><i class="bi bi-box-arrow-right"></i> Logout</button>'
        : '<a class="btn btn-outline-primary btn-sm me-2" href="/login.html">Login</a><a class="btn btn-primary btn-sm" href="/register.html">Register</a>';
      nav.innerHTML = '<nav class="navbar navbar-expand-lg site-nav sticky-top"><div class="container"><a class="navbar-brand" href="/"><span class="brand-mark"><i class="bi bi-briefcase-fill"></i></span><span class="brand-label">' + esc(settings.siteName) +
        '</span></a><button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>' +
        '<div class="collapse navbar-collapse" id="mainNav"><ul class="navbar-nav mx-auto">' + link('index.html', 'Home') + link('jobs.html', 'Jobs') + link('internships.html', 'Internships') +
        link('training.html', 'Training') + link("campus.html", "Campus") + link('companies.html', 'Companies') + link('about.html', 'About') + link('contact.html', 'Contact') +
        '</ul><div class="d-flex align-items-center">' + right + '</div></div></div></nav>';
      const lo = document.getElementById('navLogout');
      if (lo) lo.onclick = async () => {
        lo.disabled = true;
        try { await api('/auth/logout', { method: 'POST' }); location.href = '/login.html'; }
        catch (e) { toast(e.message, 'error'); lo.disabled = false; }
      };
    }
    if (foot) foot.innerHTML = '<footer class="site-footer"><div class="container"><div class="row g-4"><div class="col-md-4"><h6>' + esc(settings.siteName) + '</h6><p class="small">' + esc(settings.tagline) +
      '</p></div><div class="col-6 col-md-2"><h6>Explore</h6><ul class="list-unstyled small"><li><a href="/jobs.html">Jobs</a></li><li><a href="/internships.html">Internships</a></li><li><a href="/training.html">Training</a></li><li><a href="/campus.html">Campus Placements</a></li></ul></div>' +
      '<div class="col-6 col-md-3"><h6>Join us</h6><ul class="list-unstyled small"><li><a href="/register.html?role=student">Student / Job seeker</a></li><li><a href="/register.html?role=ceo">Company / Employer</a></li><li><a href="/register.html?role=institute">Training institute</a></li></ul></div>' +
      '<div class="col-md-3"><h6>Contact</h6><ul class="list-unstyled small"><li><i class="bi bi-envelope me-1"></i>' + esc(settings.contactEmail) + '</li><li><i class="bi bi-telephone me-1"></i>' + esc(settings.contactPhone || '-') +
      '</li><li><i class="bi bi-geo-alt me-1"></i>' + esc(settings.address || '-') + '</li></ul></div></div><hr class="border-secondary mt-4"><div class="small text-center">&copy; ' + new Date().getFullYear() + ' ' + esc(settings.siteName) + '. College academic project.</div></div></footer>';
  }

  function pagination(el, page, pages, onGo) {
    if (pages <= 1) { el.innerHTML = ''; return; }
    let h = '<nav><ul class="pagination justify-content-center mb-0">';
    const item = (p, label, dis, act) => '<li class="page-item' + (dis ? ' disabled' : '') + (act ? ' active' : '') + '"><a class="page-link" href="#" data-p="' + p + '">' + label + '</a></li>';
    h += item(page - 1, '&laquo;', page <= 1);
    for (let p = Math.max(1, page - 2); p <= Math.min(pages, page + 2); p++) h += item(p, p, false, p === page);
    h += item(page + 1, '&raquo;', page >= pages) + '</ul></nav>';
    el.innerHTML = h;
    el.querySelectorAll('a[data-p]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (!a.parentElement.classList.contains('disabled')) onGo(Number(a.dataset.p)); }));
  }

  window.App = { api, esc, getUser, dashPath, toast, fmtDate, fmtDateTime, money, salary, spinner, empty, errorBox, logo, badge, chips, qs, renderChrome, pagination };
  document.addEventListener('DOMContentLoaded', renderChrome);
})();
