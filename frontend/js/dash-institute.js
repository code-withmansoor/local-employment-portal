window.DASH_BUILD = function (user) {
  const pw = [{ name: 'currentPassword', label: 'Current password', type: 'password', required: true, col: 12 }, { name: 'newPassword', label: 'New password (min 8, letters + numbers)', type: 'password', required: true, col: 12 }];
  const trainingFields = [
    { name: 'title', label: 'Program title', required: true, col: 12 }, { name: 'description', label: 'Description', type: 'textarea', required: true, col: 12 },
    { name: 'programType', label: 'Program type', type: 'select', options: [['vocational', 'Vocational'], ['skill-development', 'Skill development'], ['technical', 'Technical']] },
    { name: 'skills', label: 'Skills covered (comma separated)', type: 'tags' }, { name: 'eligibility', label: 'Eligibility' }, { name: 'location', label: 'Location' },
    { name: 'durationWeeks', label: 'Duration (weeks)', type: 'number', required: true, col: 4 }, { name: 'fee', label: 'Fee in \u20B9 (0 = free)', type: 'number', col: 4 }, { name: 'seats', label: 'Available seats', type: 'number', col: 4 },
    { name: 'registrationDeadline', label: 'Registration deadline', type: 'date', required: true }, { name: 'startDate', label: 'Start date', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: ['active', 'closed', 'draft'] }];
  return { brand: 'Institute Portal', roleLabel: 'Training Institute', menu: [
    { id: 'overview', label: 'Overview', icon: 'speedometer2', type: 'stats', endpoint: '/institute/stats', cards: [['totalPrograms', 'Total programs', 'book'], ['livePrograms', 'Live (approved) programs', 'broadcast'], ['totalRegistrations', 'Student registrations', 'people'], ['confirmedStudents', 'Confirmed students', 'check2-circle']] },
    { id: 'profile', label: 'Institute Profile', icon: 'building', type: 'profile', endpoint: '/institute/profile', key: 'institute', logo: '/institute/logo', fields: [
      { name: 'name', label: 'Institute name', required: true }, { name: 'accreditation', label: 'Accreditation / registration no.' }, { name: 'description', label: 'About the institute', type: 'textarea', col: 12 },
      { name: 'address', label: 'Address', col: 12 }, { name: 'location', label: 'City / location' }, { name: 'website', label: 'Website' }, { name: 'contactEmail', label: 'Contact email', type: 'email' }, { name: 'contactPhone', label: 'Contact phone' }] },
    { id: 'programs', label: 'Training Programs', icon: 'journal-bookmark', type: 'table', crud: true, canCreate: true, addLabel: 'Add program', endpoint: '/institute/training', fields: trainingFields,
      filter: { key: 'approval', label: 'Approval', options: ['pending', 'approved', 'rejected'] },
      columns: [['Title', 'title'], ['Type', 'programType'], ['Weeks', 'durationWeeks'], ['Fee', 'fee', 'money'], ['Seats', 'seats'], ['Deadline', 'registrationDeadline', 'date'], ['Status', 'status', 'badge'], ['Approval', 'approval', 'badge']] },
    { id: 'registrations', label: 'Student Registrations', icon: 'people', type: 'table', endpoint: '/institute/registrations', filter: { key: 'status', label: 'Status', options: ['registered', 'confirmed', 'rejected', 'completed'] },
      columns: [['Student', 'student'], ['Email', 'email'], ['Phone', 'phone'], ['Program', 'program'], ['Date', 'createdAt', 'date'], ['Status', 'status', 'badge']],
      actions: ['confirmed:check2-circle:success:Confirm', 'rejected:x-circle:danger:Reject', 'completed:award:info:Mark completed'].map(s => { const [st, icon, cls, label] = s.split(':'); return { icon, cls, label, show: r => r.status !== st,
        run: async (r, c) => { c.toast((await c.api('/institute/registrations/' + r._id, { method: 'PATCH', body: { status: st } })).message); c.reload(); } }; }) },
    { id: 'notifications', label: 'Notifications', icon: 'bell', type: 'notifications' },
    { id: 'settings', label: 'Account Settings', icon: 'gear', type: 'form', endpoint: '/auth/password', method: 'PUT', fields: pw, submitLabel: 'Change password' }
  ] };
};
