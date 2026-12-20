const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const asyncHandler = require('../middleware/asyncHandler');
const crud = require('./crud');
const TABLE = require('../models');
const { client, unwrap, apiRow, apiRows, insert, update } = require('../services/db');
const { pick, notify } = require('../services/helpers');
const scope = req => ({ company: req.company._id });
const getRows = (table, field, ids, columns = '*') => ids.length
  ? client().from(table).select(columns).in(field, ids).then(unwrap)
  : Promise.resolve([]);

exports.jobs = crud(TABLE.Job, { scope, arrays: ['skills'], fields: ['title', 'description', 'category', 'qualification', 'experience', 'jobType',
  'salaryMin', 'salaryMax', 'vacancies', 'location', 'deadline', 'contactDetails', 'applicationInstructions', 'eligibility', 'status'] });
exports.internships = crud(TABLE.Internship, { scope, arrays: ['skills'], fields: ['title', 'description', 'category', 'durationMonths',
  'stipend', 'eligibility', 'positions', 'location', 'deadline', 'status'] });
exports.drives = crud(TABLE.CampusDrive, { scope, fields: ['title', 'collegeName', 'description', 'eligibility', 'positions', 'package',
  'driveDate', 'venue', 'location', 'status'] });
exports.training = crud(TABLE.TrainingProgram, { scope, arrays: ['skills'], extraCreate: () => ({ providerType: 'company' }),
  fields: ['title', 'description', 'programType', 'category', 'eligibility', 'durationWeeks', 'fee', 'seats', 'location', 'registrationDeadline', 'startDate', 'status'] });

exports.getCompany = asyncHandler(async (req, res) => res.json({ company: req.company }));
exports.updateCompany = asyncHandler(async (req, res) => {
  const company = await update(TABLE.Company, req.company._id, pick(req.body, ['name', 'description', 'industry', 'address', 'location', 'website', 'contactEmail', 'contactPhone']));
  res.json({ company, message: 'Company profile updated.' });
});
exports.uploadLogo = asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a PNG, JPG or WEBP image (max 1 MB).' });
  const old = req.company.logo;
  const company = await update(TABLE.Company, req.company._id, { logo: req.file.filename });
  if (old) fs.unlink(path.join(__dirname, '..', 'uploads', 'logos', old), () => {});
  res.json({ message: 'Logo updated.', logo: company.logo });
});

exports.stats = asyncHandler(async (req, res) => {
  const company = req.company._id;
  const [jobs, activeJobs, vacancyRows, apps, shortlisted, internshipShortlisted, selected, internshipSelected, internships, training, drives, internshipApps] = await Promise.all([
    client().from(TABLE.Job).select('id', { count: 'exact', head: true }).eq('company', company),
    client().from(TABLE.Job).select('id', { count: 'exact', head: true }).eq('company', company).eq('status', 'active').eq('approval', 'approved'),
    client().from(TABLE.Job).select('vacancies').eq('company', company),
    client().from(TABLE.JobApplication).select('id', { count: 'exact', head: true }).eq('company', company),
    client().from(TABLE.JobApplication).select('id', { count: 'exact', head: true }).eq('company', company).in('status', ['shortlisted', 'interview']),
    client().from(TABLE.InternshipApplication).select('id', { count: 'exact', head: true }).eq('company', company).in('status', ['shortlisted', 'interview']),
    client().from(TABLE.JobApplication).select('id', { count: 'exact', head: true }).eq('company', company).eq('status', 'selected'),
    client().from(TABLE.InternshipApplication).select('id', { count: 'exact', head: true }).eq('company', company).eq('status', 'selected'),
    client().from(TABLE.Internship).select('id', { count: 'exact', head: true }).eq('company', company).eq('status', 'active'),
    client().from(TABLE.TrainingProgram).select('id', { count: 'exact', head: true }).eq('company', company),
    client().from(TABLE.CampusDrive).select('id', { count: 'exact', head: true }).eq('company', company),
    client().from(TABLE.InternshipApplication).select('id', { count: 'exact', head: true }).eq('company', company)
  ]);
  const results = [jobs, activeJobs, vacancyRows, apps, shortlisted, internshipShortlisted, selected, internshipSelected, internships, training, drives, internshipApps];
  results.forEach(result => { if (result.error) unwrap(result); });
  res.json({ stats: { totalVacancies: (vacancyRows.data || []).reduce((sum, row) => sum + Number(row.vacancies || 0), 0),
    totalJobPosts: jobs.count || 0, activeJobPostings: activeJobs.count || 0, totalApplications: (apps.count || 0) + (internshipApps.count || 0),
    shortlisted: (shortlisted.count || 0) + (internshipShortlisted.count || 0),
    selected: (selected.count || 0) + (internshipSelected.count || 0), activeInternships: internships.count || 0,
    trainingPrograms: training.count || 0, campusDrives: drives.count || 0 }, verification: req.company.verification });
});

function applicationTable(type) { return type === 'internship' ? TABLE.InternshipApplication : TABLE.JobApplication; }
function referenceColumn(type) { return type === 'internship' ? 'internship' : 'job'; }

exports.applications = asyncHandler(async (req, res) => {
  const type = req.query.type === 'internship' ? 'internship' : 'job';
  let query = client().from(applicationTable(type)).select('*').eq('company', req.company._id).order('createdAt', { ascending: false });
  if (req.query.status) query = query.eq('status', req.query.status);
  const items = unwrap(await query);
  const [applicants, refs] = await Promise.all([
    getRows(TABLE.User, 'id', [...new Set(items.map(item => item.applicant))], 'id,name,email,phone,skills,resume'),
    getRows(type === 'internship' ? TABLE.Internship : TABLE.Job, 'id', [...new Set(items.map(item => item[referenceColumn(type)]))], 'id,title')
  ]);
  const userMap = new Map(applicants.map(item => [item.id, item]));
  const refMap = new Map(refs.map(item => [item.id, item]));
  res.json({ items: items.map(item => {
    const applicant = userMap.get(item.applicant) || {};
    const ref = refMap.get(item[referenceColumn(type)]);
    return { _id: item.id, type, status: item.status, createdAt: item.createdAt, title: ref ? ref.title : '(removed)',
      applicantName: applicant.name, applicantEmail: applicant.email, applicantPhone: applicant.phone, skills: applicant.skills,
      hasResume: !!(applicant.resume && applicant.resume.originalName), applicantId: applicant.id };
  }) });
});

async function applicationWithDetails(req, type) {
  const row = apiRow(unwrap(await client().from(applicationTable(type)).select('*').eq('id', req.params.id)
    .eq('company', req.company._id).maybeSingle()));
  if (!row) return null;
  const ref = await client().from(type === 'internship' ? TABLE.Internship : TABLE.Job).select('id,title').eq('id', row[referenceColumn(type)]).maybeSingle();
  const applicant = await client().from(TABLE.User).select('id,name,email,phone,location,skills,resume,education,bio').eq('id', row.applicant).maybeSingle();
  if (ref.error) unwrap(ref); if (applicant.error) unwrap(applicant);
  return { ...row, [referenceColumn(type)]: apiRow(ref.data), applicant: apiRow(applicant.data) };
}
exports.application = asyncHandler(async (req, res) => {
  const type = req.params.type === 'internship' ? 'internship' : 'job';
  const application = await applicationWithDetails(req, type);
  if (!application) return res.status(404).json({ message: 'Application not found.' });
  res.json({ application });
});
exports.setStatus = asyncHandler(async (req, res) => {
  const type = req.params.type === 'internship' ? 'internship' : 'job';
  const application = await applicationWithDetails(req, type);
  if (!application) return res.status(404).json({ message: 'Application not found.' });
  const changed = await update(applicationTable(type), application._id, { status: req.body.status, statusNote: req.body.note || null },
    { company: req.company._id });
  const title = application[referenceColumn(type)] ? application[referenceColumn(type)].title : 'a position';
  await notify(application.applicant, 'Application update', `Your application for "${title}" at ${req.company.name} is now: ${changed.status}.`, 'application');
  res.json({ message: 'Status updated to ' + changed.status + '.', application: { ...application, status: changed.status, statusNote: changed.statusNote } });
});
exports.scheduleInterview = asyncHandler(async (req, res) => {
  const type = req.body.applicationType === 'internship' ? 'internship' : 'job';
  const application = await applicationWithDetails({ ...req, params: { id: req.body.application } }, type);
  if (!application) return res.status(404).json({ message: 'Application not found.' });
  const title = application[referenceColumn(type)] ? application[referenceColumn(type)].title : 'Interview';
  const interview = await insert(TABLE.Interview, { company: req.company._id, candidate: application.applicant, applicationType: type,
    application: application._id, title, scheduledAt: req.body.scheduledAt, mode: req.body.mode, location: req.body.location,
    notes: req.body.notes, scheduledBy: req.user._id });
  await update(applicationTable(type), application._id, { status: 'interview' }, { company: req.company._id });
  await notify(application.applicant, 'Interview scheduled', `${req.company.name} scheduled an interview for "${title}" on ${new Date(interview.scheduledAt).toLocaleString()}.`, 'interview');
  res.status(201).json({ message: 'Interview scheduled and candidate notified.', interview });
});
exports.interviews = asyncHandler(async (req, res) => {
  const items = unwrap(await client().from(TABLE.Interview).select('*').eq('company', req.company._id).order('scheduledAt', { ascending: false }));
  const candidates = await getRows(TABLE.User, 'id', [...new Set(items.map(item => item.candidate))], 'id,name,email');
  const names = new Map(candidates.map(user => [user.id, user]));
  res.json({ items: items.map(item => ({ _id: item.id, title: item.title, candidate: names.get(item.candidate) && names.get(item.candidate).name,
    email: names.get(item.candidate) && names.get(item.candidate).email, scheduledAt: item.scheduledAt, mode: item.mode, location: item.location })) });
});
exports.notifyCandidate = asyncHandler(async (req, res) => {
  const { userId, title, message } = req.body;
  const [jobApp, internshipApp] = await Promise.all([
    client().from(TABLE.JobApplication).select('id').eq('company', req.company._id).eq('applicant', userId).limit(1),
    client().from(TABLE.InternshipApplication).select('id').eq('company', req.company._id).eq('applicant', userId).limit(1)
  ]);
  if (jobApp.error) unwrap(jobApp); if (internshipApp.error) unwrap(internshipApp);
  if (!jobApp.data.length && !internshipApp.data.length) return res.status(403).json({ message: 'You can only message candidates who applied to your company.' });
  await notify(userId, title || 'Message from ' + req.company.name, message, 'info');
  res.status(201).json({ message: 'Notification sent.' });
});
exports.trainingRegistrations = asyncHandler(async (req, res) => {
  const programs = unwrap(await client().from(TABLE.TrainingProgram).select('id').eq('company', req.company._id));
  const regs = programs.length ? unwrap(await client().from(TABLE.TrainingRegistration).select('*').in('program', programs.map(row => row.id)).order('createdAt', { ascending: false })) : [];
  const [students, fullPrograms] = await Promise.all([
    getRows(TABLE.User, 'id', [...new Set(regs.map(reg => reg.student))], 'id,name,email,phone'),
    getRows(TABLE.TrainingProgram, 'id', [...new Set(regs.map(reg => reg.program))], 'id,title')
  ]);
  const studentMap = new Map(students.map(row => [row.id, row])), programMap = new Map(fullPrograms.map(row => [row.id, row]));
  res.json({ items: regs.map(reg => ({ _id: reg.id, student: studentMap.get(reg.student)?.name, email: studentMap.get(reg.student)?.email,
    phone: studentMap.get(reg.student)?.phone, program: programMap.get(reg.program)?.title, status: reg.status, createdAt: reg.createdAt })) });
});
exports.setRegistrationStatus = asyncHandler(async (req, res) => {
  const programs = unwrap(await client().from(TABLE.TrainingProgram).select('id').eq('company', req.company._id));
  const registration = programs.length ? apiRow(unwrap(await client().from(TABLE.TrainingRegistration).select('*')
    .eq('id', req.params.id).in('program', programs.map(row => row.id)).maybeSingle())) : null;
  if (!registration) return res.status(404).json({ message: 'Registration not found.' });
  const [changed, program] = await Promise.all([
    update(TABLE.TrainingRegistration, registration._id, { status: req.body.status }),
    client().from(TABLE.TrainingProgram).select('title').eq('id', registration.program).single().then(unwrap)
  ]);
  await notify(registration.student, 'Training registration update', `Your registration for "${program.title}" is now: ${changed.status}.`, 'training');
  res.json({ message: 'Registration ' + changed.status + '.' });
});

exports.listHr = asyncHandler(async (req, res) => {
  const rows = unwrap(await client().from(TABLE.User).select('id,name,email,phone,permissions,isBlocked,createdAt')
    .eq('role', 'hr').eq('company', req.company._id).order('createdAt', { ascending: false }));
  res.json({ items: apiRows(rows) });
});
exports.inviteHr = asyncHandler(async (req, res) => {
  const tempPassword = crypto.randomBytes(6).toString('base64url') + '9a';
  const hr = await insert(TABLE.User, { name: req.body.name, email: req.body.email.toLowerCase(), password: await require('bcryptjs').hash(tempPassword, 12),
    role: 'hr', company: req.company._id, phone: req.body.phone, mustChangePassword: true,
    permissions: { canPostJobs: req.body.canPostJobs !== false && req.body.canPostJobs !== 'false',
      canManageApplicants: req.body.canManageApplicants !== false && req.body.canManageApplicants !== 'false' } });
  res.status(201).json({ message: 'HR manager created. Share this temporary password securely - it is shown only once.', tempPassword, hr: { _id: hr._id, email: hr.email } });
});
exports.updateHr = asyncHandler(async (req, res) => {
  const hr = apiRow(unwrap(await client().from(TABLE.User).select('*').eq('id', req.params.id).eq('role', 'hr')
    .eq('company', req.company._id).maybeSingle()));
  if (!hr) return res.status(404).json({ message: 'HR manager not found.' });
  const permissions = { ...hr.permissions };
  if (req.body.canPostJobs !== undefined) permissions.canPostJobs = req.body.canPostJobs === true || req.body.canPostJobs === 'true';
  if (req.body.canManageApplicants !== undefined) permissions.canManageApplicants = req.body.canManageApplicants === true || req.body.canManageApplicants === 'true';
  const values = { permissions };
  if (req.body.isBlocked !== undefined) values.isBlocked = req.body.isBlocked === true || req.body.isBlocked === 'true';
  await update(TABLE.User, hr._id, values);
  res.json({ message: 'HR manager updated.' });
});
exports.removeHr = asyncHandler(async (req, res) => {
  const hr = await client().from(TABLE.User).delete().eq('id', req.params.id).eq('role', 'hr').eq('company', req.company._id).select('id').maybeSingle();
  const deleted = unwrap(hr);
  if (!deleted) return res.status(404).json({ message: 'HR manager not found.' });
  res.json({ message: 'HR manager removed.' });
});
