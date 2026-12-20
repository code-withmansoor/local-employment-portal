window.DASH_BUILD = function (user) {
  const { api, esc, fmtDate, fmtDateTime, money, toast } = App;
  const pwFields = [{ name: 'currentPassword', label: 'Current password', type: 'password', required: true, col: 12 }, { name: 'newPassword', label: 'New password (min 8, letters + numbers)', type: 'password', required: true, col: 12 }];
  return {
    brand: 'Student Portal', roleLabel: 'Student',
    menu: [
      { id: 'overview', label: 'Overview', icon: 'speedometer2', type: 'custom', render: async (el) => {
        const [apps, saved, regs, iv, me] = await Promise.all([api('/student/applications'), api('/student/saved'), api('/student/registrations'), api('/student/interviews'), api('/auth/me')]);
        const cards = [['file-earmark-text', apps.items.length, 'Applications'], ['heart', saved.items.length, 'Saved jobs'], ['book', regs.items.length, 'Training registrations'], ['calendar-event', iv.items.length, 'Interviews']];
        const r = me.user.resume && me.user.resume.originalName;
        el.innerHTML = (r ? '' : '<div class="alert alert-warning"><i class="bi bi-exclamation-triangle me-1"></i>Upload your resume in the <a href="#resume">Resume</a> section before applying for jobs.</div>') +
          '<div class="row g-3">' + cards.map(c => '<div class="col-sm-6 col-xl-3"><div class="stat-card"><div class="stat-icon"><i class="bi bi-' + c[0] + '"></i></div><div><div class="stat-num">' + c[1] + '</div><div class="stat-label">' + c[2] + '</div></div></div></div>').join('') + '</div>' +
          '<div class="card-soft p-4 mt-4"><h2 class="h6">Quick links</h2><a class="btn btn-primary me-2" href="/jobs.html">Search jobs</a><a class="btn btn-outline-primary me-2" href="/internships.html">Internships</a><a class="btn btn-outline-primary" href="/training.html">Training programs</a></div>';
      } },
      { id: 'profile', label: 'Profile & Education', icon: 'person', type: 'profile', endpoint: '/auth/me', key: 'user', fields: [
        { name: 'name', label: 'Full name', required: true }, { name: 'phone', label: 'Phone' }, { name: 'location', label: 'Location (city)' }, { name: 'skills', label: 'Skills (comma separated)', type: 'tags', help: 'Example: html, css, javascript' },
        { name: 'bio', label: 'About me', type: 'textarea', col: 12 }, { name: 'education', label: 'Education details', type: 'education' }] },
      { id: 'resume', label: 'Resume', icon: 'file-earmark-person', type: 'custom', render: async (el) => {
        const me = (await api('/auth/me')).user, r = me.resume && me.resume.originalName;
        el.innerHTML = '<div class="card-soft p-4" style="max-width:640px"><p>' + (r ? '<i class="bi bi-file-earmark-check text-success me-1"></i>Current resume: <strong>' + esc(r) + '</strong> (uploaded ' + esc(fmtDate(me.resume.uploadedAt)) + ') &nbsp; <a href="/api/files/resume/' + me._id + '">Download</a>' : 'No resume uploaded yet.') +
          '</p><input type="file" id="rf" class="form-control mb-2" accept=".pdf,.doc,.docx"><div class="form-text mb-3">PDF, DOC or DOCX, maximum 2 MB. Only companies you apply to can view it.</div><button class="btn btn-primary" id="rb"><i class="bi bi-upload"></i> Upload resume</button></div>';
        el.querySelector('#rb').onclick = async () => { const f = el.querySelector('#rf').files[0]; if (!f) return toast('Choose a file first.', 'warning'); const fd = new FormData(); fd.append('resume', f);
          try { toast((await api('/student/resume', { method: 'POST', body: fd })).message); location.reload(); } catch (e) { toast(e.message, 'error'); } };
      } },
      { id: 'find', label: 'Search Jobs', icon: 'search', link: '/jobs.html' },
      { id: 'applications', label: 'My Applications', icon: 'file-earmark-text', type: 'table', endpoint: '/student/applications', filter: { key: 'status', label: 'Status', options: ['applied', 'shortlisted', 'interview', 'selected', 'rejected'] },
        columns: [['Type', 'kind'], ['Position', 'title'], ['Company', 'company'], ['Applied', 'createdAt', 'date'], ['Status', 'status', 'badge'], ['Note', 'note']], emptyText: 'You have not applied anywhere yet.' },
      { id: 'saved', label: 'Saved Jobs', icon: 'heart', type: 'table', endpoint: '/student/saved', columns: [['Job', 'title'], ['Company', 'company'], ['Location', 'location'], ['Deadline', 'deadline', 'date']],
        actions: [{ icon: 'box-arrow-up-right', label: 'View job', cls: 'primary', run: (r) => { location.href = '/job-details.html?id=' + r._id; } },
          { icon: 'heartbreak', label: 'Remove', cls: 'danger', run: async (r, c) => { await api('/student/saved/' + r._id, { method: 'DELETE' }); toast('Removed.'); c.reload(); } }], emptyText: 'No saved jobs. Click "Save job" on any job page.' },
      { id: 'training', label: 'My Training', icon: 'book', type: 'table', endpoint: '/student/registrations', columns: [['Program', 'title'], ['Weeks', 'weeks'], ['Fee', 'fee', 'money'], ['Registered', 'createdAt', 'date'], ['Status', 'status', 'badge']], emptyText: 'You have not registered for any program.' },
      { id: 'interviews', label: 'Interviews', icon: 'calendar-event', type: 'table', endpoint: '/student/interviews', columns: [['Position', 'title'], ['Company', 'company'], ['When', 'scheduledAt', 'datetime'], ['Mode', 'mode'], ['Where / link', 'location'], ['Notes', 'notes']], emptyText: 'No interviews scheduled yet.' },
      { id: 'notifications', label: 'Notifications', icon: 'bell', type: 'notifications' },
      { id: 'settings', label: 'Account Settings', icon: 'gear', type: 'form', endpoint: '/auth/password', method: 'PUT', fields: pwFields, submitLabel: 'Change password' }
    ]
  };
};
