/* Detail pages (job, internship, training, company). Type comes from <body data-detail="..."> */
(function () {
  const { api, esc, logo, salary, fmtDate, money, chips, getUser, toast, qs } = App;
  const kind = document.body.dataset.detail, id = qs('id'), box = document.getElementById('detail');
  const row = (icon, label, val) => val ? '<div class="col-sm-6 mb-2"><div class="meta mb-0"><i class="bi bi-' + icon + '"></i>' + label + '</div><div>' + val + '</div></div>' : '';
  const nl = (t) => '<div class="job-desc">' + esc(t) + '</div>';
  let user = null;

  const modal = (title, bodyHtml, onSubmit, btn) => {
    const m = document.createElement('div'); m.className = 'modal fade';
    m.innerHTML = '<div class="modal-dialog"><form class="modal-content"><div class="modal-header"><h5 class="modal-title">' + esc(title) + '</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary">' + esc(btn) + '</button></div></form></div>';
    document.body.appendChild(m); const bm = new bootstrap.Modal(m); bm.show(); m.addEventListener('hidden.bs.modal', () => m.remove());
    m.querySelector('form').addEventListener('submit', async (e) => { e.preventDefault(); const b = e.submitter; b.disabled = true;
      try { await onSubmit(new FormData(e.target)); bm.hide(); } catch (err) { toast(err.message, 'error'); } finally { b.disabled = false; } });
  };
  const needLogin = () => { location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search); };
  const reportBtn = (type) => user ? '<button class="btn btn-link btn-sm text-danger" id="reportBtn"><i class="bi bi-flag"></i> Report</button>' : '';
  function wireReport(type) {
    const b = document.getElementById('reportBtn'); if (!b) return;
    b.onclick = () => modal('Report this listing', '<label class="form-label">What is wrong? (fake, misleading, scam...)</label><textarea name="reason" class="form-control" rows="4" required minlength="5"></textarea>',
      async (f) => { const r = await api('/reports', { method: 'POST', body: { type, target: id, reason: f.get('reason') } }); toast(r.message); }, 'Submit report');
  }
  function applyBox(label, path, withCover) {
    if (!user) return '<button class="btn btn-primary btn-lg w-100" id="actBtn">Log in to ' + label.toLowerCase() + '</button>';
    if (user.role !== 'student') return '<div class="alert alert-info mb-0 small">Only student / job seeker accounts can ' + label.toLowerCase() + '.</div>';
    return '<button class="btn btn-primary btn-lg w-100" id="actBtn">' + label + '</button>';
  }
  function wireAct(label, path, withCover) {
    const b = document.getElementById('actBtn'); if (!b) return;
    b.onclick = () => {
      if (!user) return needLogin();
      modal(label, withCover ? '<label class="form-label">Cover letter (optional)</label><textarea name="coverLetter" class="form-control" rows="5" maxlength="3000"></textarea><div class="form-text">Your uploaded resume will be shared with the company.</div>'
        : '<p>Confirm your registration for this program?</p>',
        async (f) => { const r = await api(path, { method: 'POST', body: withCover ? { coverLetter: f.get('coverLetter') } : {} }); toast(r.message); b.disabled = true; b.textContent = 'Done'; }, label);
    };
  }

  const R = {
    async job() {
      const { job: j } = await api('/public/jobs/' + id); document.title = j.title;
      const saveBtn = user && user.role === 'student' ? '<button class="btn btn-outline-primary w-100 mt-2" id="saveBtn"><i class="bi bi-heart"></i> Save job</button>' : '';
      box.innerHTML = '<div class="row g-4"><div class="col-lg-8"><div class="card-soft p-4"><div class="d-flex gap-3 mb-3">' + logo(j.company, true) + '<div><h1 class="h3 mb-1">' + esc(j.title) + '</h1>' +
        '<a href="/company-details.html?id=' + j.company._id + '">' + esc(j.company.name) + '</a><div class="meta mt-1"><i class="bi bi-geo-alt"></i>' + esc(j.location) + '</div></div></div><div class="row">' +
        row('currency-rupee', 'Salary', esc(salary(j.salaryMin, j.salaryMax))) + row('clock', 'Job type', esc(j.jobType)) + row('people', 'Vacancies', j.vacancies) + row('briefcase', 'Experience', j.experience + ' year(s) minimum') +
        row('mortarboard', 'Qualification', esc(j.qualification)) + row('tag', 'Category', esc(j.category)) + row('calendar-x', 'Apply before', fmtDate(j.deadline)) + '</div><hr>' +
        '<h2 class="h6">Job description</h2>' + nl(j.description) + (j.eligibility ? '<h2 class="h6 mt-3">Eligibility</h2>' + nl(j.eligibility) : '') +
        '<h2 class="h6 mt-3">Required skills</h2><div>' + chips(j.skills) + '</div>' + (j.applicationInstructions ? '<h2 class="h6 mt-3">How to apply</h2>' + nl(j.applicationInstructions) : '') +
        (j.contactDetails ? '<h2 class="h6 mt-3">Contact</h2>' + nl(j.contactDetails) : '') + '</div></div><div class="col-lg-4"><div class="card-soft p-3">' + applyBox('Apply now') + saveBtn +
        '<div class="text-center mt-2">' + reportBtn() + '</div></div></div></div>';
      wireAct('Apply now', '/student/jobs/' + id + '/apply', true); wireReport('job');
      const sb = document.getElementById('saveBtn'); if (sb) sb.onclick = async () => { try { toast((await api('/student/saved/' + id, { method: 'POST' })).message); } catch (e) { toast(e.message, 'error'); } };
    },
    async internship() {
      const { internship: j } = await api('/public/internships/' + id); document.title = j.title;
      box.innerHTML = '<div class="row g-4"><div class="col-lg-8"><div class="card-soft p-4"><div class="d-flex gap-3 mb-3">' + logo(j.company, true) + '<div><h1 class="h3 mb-1">' + esc(j.title) + '</h1>' +
        '<a href="/company-details.html?id=' + j.company._id + '">' + esc(j.company.name) + '</a></div></div><div class="row">' +
        row('hourglass-split', 'Duration', j.durationMonths + ' month(s)') + row('cash', 'Stipend', j.stipend ? '\u20B9' + j.stipend.toLocaleString('en-IN') + ' / month' : 'Unpaid') + row('geo-alt', 'Location', esc(j.location)) +
        row('people', 'Positions', j.positions) + row('calendar-x', 'Apply before', fmtDate(j.deadline)) + '</div><hr><h2 class="h6">About the internship</h2>' + nl(j.description) +
        (j.eligibility ? '<h2 class="h6 mt-3">Eligibility</h2>' + nl(j.eligibility) : '') + '<h2 class="h6 mt-3">Skills</h2>' + chips(j.skills) + '</div></div>' +
        '<div class="col-lg-4"><div class="card-soft p-3">' + applyBox('Apply now') + '<div class="text-center mt-2">' + reportBtn() + '</div></div></div></div>';
      wireAct('Apply now', '/student/internships/' + id + '/apply', true); wireReport('internship');
    },
    async training() {
      const { program: t } = await api('/public/training/' + id); document.title = t.title; const p = t.company || t.institute || {};
      box.innerHTML = '<div class="row g-4"><div class="col-lg-8"><div class="card-soft p-4"><div class="d-flex gap-3 mb-3">' + logo(p, true) + '<div><h1 class="h3 mb-1">' + esc(t.title) + '</h1><div>' + esc(p.name) + '</div></div></div><div class="row">' +
        row('tag', 'Type', esc(t.programType)) + row('cash', 'Fees', t.fee ? money(t.fee) : 'Free') + row('hourglass-split', 'Duration', t.durationWeeks + ' week(s)') + row('people', 'Seats', t.seats) +
        row('geo-alt', 'Location', esc(t.location)) + row('calendar-event', 'Starts', t.startDate ? fmtDate(t.startDate) : '') + row('calendar-x', 'Register before', fmtDate(t.registrationDeadline)) + '</div><hr>' +
        '<h2 class="h6">About the program</h2>' + nl(t.description) + (t.eligibility ? '<h2 class="h6 mt-3">Eligibility</h2>' + nl(t.eligibility) : '') + '<div class="mt-3">' + chips(t.skills) + '</div></div></div>' +
        '<div class="col-lg-4"><div class="card-soft p-3">' + applyBox('Register now') + '<div class="text-center mt-2">' + reportBtn() + '</div></div></div></div>';
      wireAct('Register now', '/student/training/' + id + '/register', false); wireReport('training');
    },
    async company() {
      const { company: c, jobs, internships } = await api('/public/companies/' + id); document.title = c.name;
      box.innerHTML = '<div class="card-soft p-4 mb-4"><div class="d-flex gap-3 align-items-center">' + logo(c, true) + '<div><h1 class="h3 mb-1">' + esc(c.name) + ' <i class="bi bi-patch-check-fill text-primary fs-5" title="Verified by admin"></i></h1>' +
        '<div class="meta">' + esc(c.industry || '') + ' &middot; <i class="bi bi-geo-alt"></i>' + esc(c.location || '-') + '</div>' + (c.website ? '<a class="small" rel="noopener" target="_blank" href="' + esc(c.website) + '">' + esc(c.website) + '</a>' : '') + '</div></div>' +
        (c.description ? '<hr>' + nl(c.description) : '') + '</div><h2 class="h5">Open jobs (' + jobs.length + ')</h2><div class="row g-3 mb-4">' +
        (jobs.length ? jobs.map(j => Cards.job({ ...j, company: c })).join('') : '<div class="col-12">' + App.empty('No open jobs right now.') + '</div>') + '</div><h2 class="h5">Internships (' + internships.length + ')</h2><div class="row g-3">' +
        (internships.length ? internships.map(j => Cards.internship({ ...j, company: c })).join('') : '<div class="col-12">' + App.empty('No internships right now.') + '</div>') + '</div>';
    }
  };
  getUser().then(u => { user = u; return R[kind](); }).catch(e => { box.innerHTML = '<div class="state-box"><i class="bi bi-exclamation-circle"></i>' + esc(e.message) + '<div class="mt-3"><a class="btn btn-primary" href="/">Back to home</a></div></div>'; });
})();
