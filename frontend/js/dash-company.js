/* Used by BOTH the CEO dashboard (/company/) and the HR dashboard (/hr/). HR sees fewer menu items. */
window.DASH_BUILD = function (user) {
  const isCeo = user.role === 'ceo', P = user.permissions || {};
  const canPost = isCeo || P.canPostJobs, canApps = isCeo || P.canManageApplicants;
  const { esc, fmtDate, fmtDateTime, chips, badge } = App;
  const pw = [{ name: 'currentPassword', label: 'Current password', type: 'password', required: true, col: 12 }, { name: 'newPassword', label: 'New password (min 8, letters + numbers)', type: 'password', required: true, col: 12 }];
  const statusOpts = ['active', 'closed', 'draft'];
  const approvalCols = [['Status', 'status', 'badge'], ['Approval', 'approval', 'badge']];
  const approvalFilter = { key: 'approval', label: 'Approval', options: ['pending', 'approved', 'rejected'] };

  const jobFields = [
    { name: 'title', label: 'Job title', required: true, col: 12 }, { name: 'description', label: 'Job description & requirements', type: 'textarea', required: true, col: 12, rows: 5 },
    { name: 'category', label: 'Job category' }, { name: 'jobType', label: 'Job type', type: 'select', options: ['full-time', 'part-time', 'contract', 'remote', 'apprenticeship'] },
    { name: 'skills', label: 'Required skills (comma separated)', type: 'tags' }, { name: 'qualification', label: 'Educational qualification' },
    { name: 'experience', label: 'Experience (years)', type: 'number', col: 4 }, { name: 'salaryMin', label: 'Salary min (\u20B9/month)', type: 'number', col: 4 }, { name: 'salaryMax', label: 'Salary max (\u20B9/month)', type: 'number', col: 4 },
    { name: 'vacancies', label: 'Number of vacancies', type: 'number', col: 4 }, { name: 'location', label: 'Job location', required: true, col: 4 }, { name: 'deadline', label: 'Application deadline', type: 'date', required: true, col: 4 },
    { name: 'eligibility', label: 'Eligibility criteria', type: 'textarea', rows: 2 }, { name: 'applicationInstructions', label: 'Application instructions', type: 'textarea', rows: 2 },
    { name: 'contactDetails', label: 'Contact details' }, { name: 'status', label: 'Job status', type: 'select', options: statusOpts }];
  const internFields = [
    { name: 'title', label: 'Internship title', required: true, col: 12 }, { name: 'description', label: 'Description', type: 'textarea', required: true, col: 12 }, { name: 'skills', label: 'Skills (comma separated)', type: 'tags' }, { name: 'category', label: 'Category' },
    { name: 'durationMonths', label: 'Duration (months)', type: 'number', required: true, col: 4 }, { name: 'stipend', label: 'Stipend (\u20B9/month, 0 = unpaid)', type: 'number', col: 4 }, { name: 'positions', label: 'Positions', type: 'number', col: 4 },
    { name: 'location', label: 'Location', required: true, col: 4 }, { name: 'deadline', label: 'Application deadline', type: 'date', required: true, col: 4 }, { name: 'status', label: 'Status', type: 'select', options: statusOpts, col: 4 },
    { name: 'eligibility', label: 'Eligibility requirements', type: 'textarea', rows: 2, col: 12 }];
  const trainFields = [
    { name: 'title', label: 'Program title', required: true, col: 12 }, { name: 'description', label: 'Description', type: 'textarea', required: true, col: 12 },
    { name: 'programType', label: 'Type', type: 'select', options: [['vocational', 'Vocational'], ['skill-development', 'Skill development'], ['technical', 'Technical']] }, { name: 'skills', label: 'Skills (comma separated)', type: 'tags' },
    { name: 'eligibility', label: 'Eligibility' }, { name: 'location', label: 'Location' }, { name: 'durationWeeks', label: 'Duration (weeks)', type: 'number', required: true, col: 4 },
    { name: 'fee', label: 'Fee in \u20B9 (0 = free)', type: 'number', col: 4 }, { name: 'seats', label: 'Seats', type: 'number', col: 4 }, { name: 'registrationDeadline', label: 'Registration deadline', type: 'date', required: true }, { name: 'startDate', label: 'Start date', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: statusOpts }];
  const driveFields = [
    { name: 'title', label: 'Drive title', required: true, col: 12 }, { name: 'collegeName', label: 'College name', required: true }, { name: 'driveDate', label: 'Drive date', type: 'date', required: true },
    { name: 'description', label: 'Description', type: 'textarea', col: 12 }, { name: 'eligibility', label: 'Eligibility' }, { name: 'positions', label: 'Positions offered' }, { name: 'package', label: 'Package / salary' },
    { name: 'venue', label: 'Venue' }, { name: 'location', label: 'City' }, { name: 'status', label: 'Status', type: 'select', options: ['active', 'closed'] }];

  // ---- recruitment helpers ----
  const refTitle = (r) => esc(r.title);
  async function setStatus(r, status, c, note) { const res = await c.api('/company/applications/' + r.type + '/' + r._id, { method: 'PATCH', body: { status, note } }); c.toast(res.message); c.reload(); }
  async function schedule(r, c) {
    const v = await c.formModal({ title: 'Schedule interview for ' + r.applicantName, submitLabel: 'Schedule & notify', fields: [
      { name: 'scheduledAt', label: 'Date & time', type: 'datetime', required: true }, { name: 'mode', label: 'Mode', type: 'select', options: [['in-person', 'In person'], ['video', 'Video call'], ['phone', 'Phone']] },
      { name: 'location', label: 'Venue or meeting link', col: 12 }, { name: 'notes', label: 'Notes for candidate', type: 'textarea', rows: 2, col: 12 }] });
    if (!v) return; const res = await c.api('/company/interviews', { method: 'POST', body: { ...v, applicationType: r.type, application: r._id } }); c.toast(res.message); c.reload();
  }
  async function message(r, c) {
    const v = await c.formModal({ title: 'Message ' + r.applicantName, submitLabel: 'Send', fields: [{ name: 'title', label: 'Title', col: 12 }, { name: 'message', label: 'Message', type: 'textarea', required: true, col: 12 }] });
    if (v) c.toast((await c.api('/company/notify', { method: 'POST', body: { ...v, userId: r.applicantId } })).message);
  }
  async function detail(r, c) {
    const { application: a } = await c.api('/company/applications/' + r.type + '/' + r._id), u = a.applicant;
    const edu = (u.education || []).map(e => '<li>' + esc(e.degree) + ', ' + esc(e.institution) + (e.year ? ' (' + e.year + ')' : '') + '</li>').join('') || '<li class="text-muted">Not provided</li>';
    const m = c.showModal('Candidate: ' + u.name, '<div class="row g-3"><div class="col-md-6"><div class="meta">Applied for</div><div class="fw-semibold">' + refTitle(r) + '</div></div><div class="col-md-6"><div class="meta">Status</div>' + badge(a.status) + '</div>' +
      '<div class="col-md-6"><div class="meta">Email</div>' + esc(u.email) + '</div><div class="col-md-6"><div class="meta">Phone</div>' + esc(u.phone || '-') + '</div><div class="col-md-6"><div class="meta">Location</div>' + esc(u.location || '-') + '</div>' +
      '<div class="col-md-6"><div class="meta">Resume</div>' + (u.resume && u.resume.originalName ? '<a href="/api/files/resume/' + u._id + '"><i class="bi bi-download"></i> ' + esc(u.resume.originalName) + '</a>' : '<span class="text-muted">None</span>') + '</div>' +
      '<div class="col-12"><div class="meta">Skills</div>' + (chips(u.skills) || '-') + '</div><div class="col-12"><div class="meta">Education</div><ul class="mb-0">' + edu + '</ul></div>' +
      '<div class="col-12"><div class="meta">About</div><div style="white-space:pre-line">' + esc(u.bio || '-') + '</div></div><div class="col-12"><div class="meta">Cover letter</div><div style="white-space:pre-line">' + esc(a.coverLetter || '-') + '</div></div></div>', { size: 'modal-lg',
      footer: '<button class="btn btn-outline-info" data-s="shortlisted">Shortlist</button><button class="btn btn-outline-warning" data-s="interview">Interview</button><button class="btn btn-outline-success" data-s="selected">Select</button><button class="btn btn-outline-danger" data-s="rejected">Reject</button>' });
    m.el.querySelector('.modal-footer').addEventListener('click', async (e) => { const b = e.target.closest('button[data-s]'); if (!b) return; m.hide();
      try { if (b.dataset.s === 'interview') await schedule(r, c); else await setStatus(r, b.dataset.s, c); } catch (err) { c.toast(err.message, 'error'); } });
  }
  const appView = (id, label, type) => ({ id, label, icon: type === 'job' ? 'file-earmark-person' : 'mortarboard', type: 'table', endpoint: '/company/applications?type=' + type, filter: { key: 'status', label: 'Status', options: ['applied', 'shortlisted', 'interview', 'selected', 'rejected'] },
    emptyText: 'No applications received yet.', columns: [['Candidate', 'applicantName'], ['Email', 'applicantEmail'], [type === 'job' ? 'Job' : 'Internship', 'title'], ['Skills', 'skills', 'chips'], ['Resume', r => r.hasResume ? '<i class="bi bi-file-earmark-check text-success"></i>' : '-', 'html'], ['Applied', 'createdAt', 'date'], ['Status', 'status', 'badge']],
    actions: [{ icon: 'eye', label: 'View profile & resume', cls: 'primary', run: detail }, { icon: 'check2', label: 'Shortlist', cls: 'info', show: r => r.status === 'applied', run: (r, c) => setStatus(r, 'shortlisted', c) },
      { icon: 'calendar-plus', label: 'Schedule interview', cls: 'warning', show: r => ['applied', 'shortlisted', 'interview'].includes(r.status), run: schedule }, { icon: 'award', label: 'Select', cls: 'success', show: r => r.status !== 'selected', run: (r, c) => setStatus(r, 'selected', c) },
      { icon: 'x-lg', label: 'Reject', cls: 'danger', show: r => r.status !== 'rejected', run: async (r, c) => { const v = await c.formModal({ title: 'Reject application', fields: [{ name: 'note', label: 'Reason (optional, shown to candidate)', type: 'textarea', rows: 2, col: 12 }], submitLabel: 'Reject' }); if (v) setStatus(r, 'rejected', c, v.note); } },
      { icon: 'chat-dots', label: 'Message candidate', run: message }] });

  const regActions = ['confirmed:check2-circle:success:Confirm', 'rejected:x-circle:danger:Reject', 'completed:award:info:Mark completed'].map(s => { const [st, icon, cls, label] = s.split(':'); return { icon, cls, label, show: r => r.status !== st,
    run: async (r, c) => { c.toast((await c.api('/company/training-registrations/' + r._id, { method: 'PATCH', body: { status: st } })).message); c.reload(); } }; });

  const crudView = (id, label, icon, ep, fields, cols, add) => ({ id, label, icon, type: 'table', crud: true, canCreate: canPost, canEdit: canPost, canDelete: canPost, addLabel: add, endpoint: ep, fields, filter: approvalFilter, columns: cols,
    help: 'New postings are reviewed by the administrator. They become public once your company is verified and the posting is approved.', emptyText: 'Nothing here yet. Click the add button to create your first one.' });
  if (!canPost) { /* HR without posting permission can only view */ }
  const stripCrud = (v) => canPost ? v : { ...v, crud: false };

  const menu = [
    { id: 'overview', label: 'Overview', icon: 'speedometer2', type: 'stats', endpoint: '/company/stats', cards: [['totalVacancies', 'Total vacancies', 'people'], ['totalJobPosts', 'Total job posts', 'briefcase'], ['activeJobPostings', 'Active job postings', 'broadcast'],
      ['totalApplications', 'Total applications', 'file-earmark-text'], ['shortlisted', 'Shortlisted candidates', 'check2-square'], ['selected', 'Selected candidates', 'award'], ['activeInternships', 'Active internships', 'mortarboard'],
      ['trainingPrograms', 'Published training programs', 'book'], ['campusDrives', 'Campus placement drives', 'building']] }];
  if (isCeo) menu.push({ id: 'profile', label: 'Company Profile', icon: 'building', type: 'profile', endpoint: '/company/profile', key: 'company', logo: '/company/logo', fields: [
    { name: 'name', label: 'Company name', required: true }, { name: 'industry', label: 'Industry category' }, { name: 'description', label: 'Company description', type: 'textarea', col: 12, rows: 5 },
    { name: 'address', label: 'Address', col: 12 }, { name: 'location', label: 'City / location' }, { name: 'website', label: 'Website' }, { name: 'contactEmail', label: 'Contact email', type: 'email' }, { name: 'contactPhone', label: 'Contact phone' }] });
  menu.push(stripCrud(crudView('jobs', 'Job Vacancies', 'briefcase', '/company/jobs', jobFields, [['Title', 'title'], ['Location', 'location'], ['Vacancies', 'vacancies'], ['Deadline', 'deadline', 'date'], ...approvalCols], 'Add job')),
    stripCrud(crudView('internships', 'Internships', 'mortarboard', '/company/internships', internFields, [['Title', 'title'], ['Months', 'durationMonths'], ['Stipend', 'stipend', 'money'], ['Deadline', 'deadline', 'date'], ...approvalCols], 'Add internship')),
    stripCrud(crudView('training', 'Training Programs', 'book', '/company/training', trainFields, [['Title', 'title'], ['Type', 'programType'], ['Weeks', 'durationWeeks'], ['Fee', 'fee', 'money'], ['Seats', 'seats'], ...approvalCols], 'Add program')),
    stripCrud(crudView('drives', 'Campus Drives', 'building', '/company/drives', driveFields, [['Title', 'title'], ['College', 'collegeName'], ['Date', 'driveDate', 'date'], ['Package', 'package'], ...approvalCols], 'Add campus drive')));
  if (canApps) menu.push(appView('applications', 'Job Applications', 'job'), appView('internship-applications', 'Internship Applications', 'internship'),
    { id: 'interviews', label: 'Interviews', icon: 'calendar-event', type: 'table', endpoint: '/company/interviews', columns: [['Candidate', 'candidate'], ['Email', 'email'], ['Position', 'title'], ['When', 'scheduledAt', 'datetime'], ['Mode', 'mode'], ['Where', 'location']], emptyText: 'No interviews scheduled.' });
  menu.push({ id: 'registrations', label: 'Training Registrations', icon: 'people', type: 'table', endpoint: '/company/training-registrations', filter: { key: 'status', label: 'Status', options: ['registered', 'confirmed', 'rejected', 'completed'] },
    columns: [['Student', 'student'], ['Email', 'email'], ['Phone', 'phone'], ['Program', 'program'], ['Date', 'createdAt', 'date'], ['Status', 'status', 'badge']], actions: canPost ? regActions : [], emptyText: 'No registrations yet.' });
  if (isCeo) menu.push({ id: 'hr', label: 'HR Managers', icon: 'person-badge', type: 'table', endpoint: '/company/hr', canCreate: true, addLabel: 'Invite HR manager', help: 'HR managers can only access your company data. A temporary password is generated when you invite someone.',
    fields: [{ name: 'name', label: 'Full name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'phone', label: 'Phone' }, { name: 'canPostJobs', label: 'Can post jobs, internships & programs', type: 'checkbox', value: true }, { name: 'canManageApplicants', label: 'Can manage applicants', type: 'checkbox', value: true }],
    columns: [['Name', 'name'], ['Email', 'email'], ['Post jobs', 'permissions.canPostJobs', 'bool'], ['Manage applicants', 'permissions.canManageApplicants', 'bool'], ['Blocked', 'isBlocked', 'bool'], ['Added', 'createdAt', 'date']],
    afterCreate: (r, c) => { const m = c.showModal('HR manager created', '<p>Share this temporary password securely. <strong>It is shown only once.</strong></p><div class="input-group"><input class="form-control font-monospace" readonly value="' + esc(r.tempPassword) + '"></div><p class="small text-muted mt-2">The HR manager logs in at the normal login page and is asked to change it.</p>', { footer: '<button class="btn btn-primary" data-bs-dismiss="modal">Done</button>' }); m.el.addEventListener('hidden.bs.modal', () => c.reload()); },
    actions: [{ icon: 'person-gear', label: 'Toggle "post jobs" permission', cls: 'primary', run: async (r, c) => { await c.api('/company/hr/' + r._id, { method: 'PUT', body: { canPostJobs: !r.permissions.canPostJobs } }); c.reload(); } },
      { icon: 'people', label: 'Toggle "manage applicants" permission', cls: 'primary', run: async (r, c) => { await c.api('/company/hr/' + r._id, { method: 'PUT', body: { canManageApplicants: !r.permissions.canManageApplicants } }); c.reload(); } },
      { icon: 'slash-circle', label: 'Block / unblock', cls: 'warning', run: async (r, c) => { await c.api('/company/hr/' + r._id, { method: 'PUT', body: { isBlocked: !r.isBlocked } }); c.reload(); } },
      { icon: 'trash', label: 'Remove', cls: 'danger', run: async (r, c) => { if (await c.confirmBox('Remove HR manager ' + r.name + '?')) { c.toast((await c.api('/company/hr/' + r._id, { method: 'DELETE' })).message); c.reload(); } } }] });
  menu.push({ id: 'notifications', label: 'Notifications', icon: 'bell', type: 'notifications' },
    { id: 'settings', label: 'Account Settings', icon: 'gear', type: 'form', endpoint: '/auth/password', method: 'PUT', fields: pw, submitLabel: 'Change password' });
  return { brand: isCeo ? 'Company Dashboard' : 'HR Dashboard', roleLabel: isCeo ? 'Company CEO' : 'HR Manager', menu };
};
