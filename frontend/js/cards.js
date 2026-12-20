/* Card renderers shared by home page and listing pages */
(function () {
  const { esc, logo, salary, fmtDate, money, chips } = App;
  const col = (inner) => '<div class="col-md-6 col-xl-4">' + inner + '</div>';
  window.Cards = {
    job: (j) => col('<a class="card-soft p-3 h-100" href="/job-details.html?id=' + j._id + '"><div class="d-flex gap-3 mb-2">' + logo(j.company) +
      '<div><h3 class="h6 mb-0">' + esc(j.title) + '</h3><div class="meta">' + esc(j.company && j.company.name) + '</div></div></div>' +
      '<div class="meta mb-1"><i class="bi bi-geo-alt"></i>' + esc(j.location) + ' &nbsp; <i class="bi bi-clock"></i>' + esc(j.jobType) + '</div>' +
      '<div class="meta mb-2"><i class="bi bi-currency-rupee"></i>' + esc(salary(j.salaryMin, j.salaryMax)) + '</div><div>' + chips((j.skills || []).slice(0, 4)) + '</div>' +
      '<div class="meta mt-2">Apply by ' + fmtDate(j.deadline) + '</div></a>'),
    internship: (j) => col('<a class="card-soft p-3 h-100" href="/internship-details.html?id=' + j._id + '"><div class="d-flex gap-3 mb-2">' + logo(j.company) +
      '<div><h3 class="h6 mb-0">' + esc(j.title) + '</h3><div class="meta">' + esc(j.company && j.company.name) + '</div></div></div>' +
      '<div class="meta mb-1"><i class="bi bi-geo-alt"></i>' + esc(j.location) + ' &nbsp; <i class="bi bi-hourglass-split"></i>' + j.durationMonths + ' month(s)</div>' +
      '<div class="meta mb-2"><i class="bi bi-cash"></i>Stipend: ' + (j.stipend ? '\u20B9' + j.stipend.toLocaleString('en-IN') + ' / month' : 'Unpaid') + '</div><div>' + chips((j.skills || []).slice(0, 4)) + '</div>' +
      '<div class="meta mt-2">Apply by ' + fmtDate(j.deadline) + '</div></a>'),
    training: (t) => { const p = t.company || t.institute || {}; return col('<a class="card-soft p-3 h-100" href="/training-details.html?id=' + t._id + '"><div class="d-flex gap-3 mb-2">' + logo(p) +
      '<div><h3 class="h6 mb-0">' + esc(t.title) + '</h3><div class="meta">' + esc(p.name) + '</div></div></div>' +
      '<div class="mb-2"><span class="chip">' + esc(t.programType) + '</span><span class="chip">' + (t.fee ? money(t.fee) : 'Free') + '</span></div>' +
      '<div class="meta mb-1"><i class="bi bi-hourglass-split"></i>' + t.durationWeeks + ' week(s) &nbsp; <i class="bi bi-people"></i>' + t.seats + ' seats</div>' +
      '<div class="meta"><i class="bi bi-geo-alt"></i>' + esc(t.location || '-') + '</div><div class="meta mt-2">Register by ' + fmtDate(t.registrationDeadline) + '</div></a>'); },
    campus: (d) => col('<div class="card-soft p-3 h-100"><div class="d-flex gap-3 mb-2">' + logo(d.company) + '<div><h3 class="h6 mb-0">' + esc(d.title) + '</h3><div class="meta">' + esc(d.company && d.company.name) + '</div></div></div>' +
      '<div class="meta mb-1"><i class="bi bi-mortarboard"></i>' + esc(d.collegeName) + '</div><div class="meta mb-1"><i class="bi bi-calendar-event"></i>' + fmtDate(d.driveDate) + (d.venue ? ' &middot; ' + esc(d.venue) : '') + '</div>' +
      (d.package ? '<div class="meta mb-1"><i class="bi bi-cash"></i>' + esc(d.package) + '</div>' : '') + (d.positions ? '<div class="meta mb-1"><i class="bi bi-person-workspace"></i>' + esc(d.positions) + '</div>' : '') +
      (d.eligibility ? '<div class="meta"><i class="bi bi-check2-circle"></i>' + esc(d.eligibility) + '</div>' : '') + '</div>'),
    company: (c) => col('<a class="card-soft p-3 h-100" href="/company-details.html?id=' + c._id + '"><div class="d-flex gap-3 mb-2">' + logo(c) + '<div><h3 class="h6 mb-0">' + esc(c.name) +
      ' <i class="bi bi-patch-check-fill text-primary" title="Verified"></i></h3><div class="meta">' + esc(c.industry || 'Company') + '</div></div></div><div class="meta"><i class="bi bi-geo-alt"></i>' + esc(c.location || '-') + '</div></a>')
  };
})();
