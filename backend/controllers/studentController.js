const fs = require('fs');
const path = require('path');
const asyncHandler = require('../middleware/asyncHandler');
const TABLE = require('../models');
const { client, unwrap, apiRow, apiRows, insert, update } = require('../services/db');
const { notify } = require('../services/helpers');

const today = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
const lookup = (table, ids) => ids.length
  ? client().from(table).select('*').in('id', ids).then(unwrap)
  : Promise.resolve([]);

exports.uploadResume = asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Please choose a PDF, DOC or DOCX file (max 2 MB).' });
  const old = req.user.resume && req.user.resume.path;
  const resume = { path: req.file.filename, originalName: req.file.originalname, uploadedAt: new Date().toISOString() };
  await update(TABLE.User, req.user._id, { resume });
  if (old) fs.unlink(path.join(__dirname, '..', 'uploads', 'resumes', old), () => {});
  res.json({ message: 'Resume uploaded.', resume: { originalName: req.file.originalname, uploadedAt: resume.uploadedAt } });
});

async function openCompany(id) {
  return apiRow(unwrap(await client().from(TABLE.Company).select('id').eq('id', id).eq('verification', 'verified').eq('isBlocked', false).maybeSingle()));
}

async function applyTo(req, res, table, refColumn, unavailableMessage) {
  const item = apiRow(unwrap(await client().from(table).select('*').eq('id', req.params.id).maybeSingle()));
  if (!item || item.approval !== 'approved' || item.status !== 'active' || new Date(item.deadline) < new Date(today()) || !(await openCompany(item.company)))
    return res.status(400).json({ message: unavailableMessage });
  if (!req.user.resume || !req.user.resume.path) return res.status(400).json({ message: 'Please upload your resume in your profile before applying.' });
  const application = await insert(refColumn === 'job' ? TABLE.JobApplication : TABLE.InternshipApplication,
    { [refColumn]: item._id, company: item.company, applicant: req.user._id, coverLetter: req.body.coverLetter });
  const company = unwrap(await client().from(TABLE.Company).select('owner').eq('id', item.company).single());
  await notify(company.owner, refColumn === 'job' ? 'New job application' : 'New internship application',
    `${req.user.name} applied for "${item.title}".`, 'application');
  res.status(201).json({ message: 'Application submitted successfully.', application });
}

exports.applyJob = asyncHandler((req, res) => applyTo(req, res, TABLE.Job, 'job', 'This job is not open for applications.'));
exports.applyInternship = asyncHandler((req, res) => applyTo(req, res, TABLE.Internship, 'internship', 'This internship is not open for applications.'));

exports.registerTraining = asyncHandler(async (req, res) => {
  const program = apiRow(unwrap(await client().from(TABLE.TrainingProgram).select('*').eq('id', req.params.id).maybeSingle()));
  if (!program || program.approval !== 'approved' || program.status !== 'active' || new Date(program.registrationDeadline) < new Date(today()))
    return res.status(400).json({ message: 'Registration is closed for this program.' });
  const existing = unwrap(await client().from(TABLE.TrainingRegistration).select('id').eq('program', program._id).eq('student', req.user._id).maybeSingle());
  if (existing) return res.status(409).json({ message: 'You are already registered for this program.' });
  const taken = await client().from(TABLE.TrainingRegistration).select('id', { count: 'exact', head: true }).eq('program', program._id).neq('status', 'rejected');
  if (taken.error) unwrap(taken);
  if ((taken.count || 0) >= program.seats) return res.status(400).json({ message: 'No seats are available for this program.' });
  const registration = await insert(TABLE.TrainingRegistration, { program: program._id, student: req.user._id });
  const providerTable = program.providerType === 'company' ? TABLE.Company : TABLE.TrainingInstitute;
  const providerId = program.providerType === 'company' ? program.company : program.institute;
  const provider = unwrap(await client().from(providerTable).select('owner').eq('id', providerId).single());
  await notify(provider.owner, 'New training registration', `${req.user.name} registered for "${program.title}".`, 'training');
  res.status(201).json({ message: 'You are registered for this program.', registration });
});

exports.myApplications = asyncHandler(async (req, res) => {
  const [jobs, internships] = await Promise.all([
    client().from(TABLE.JobApplication).select('*').eq('applicant', req.user._id).order('createdAt', { ascending: false }).then(unwrap),
    client().from(TABLE.InternshipApplication).select('*').eq('applicant', req.user._id).order('createdAt', { ascending: false }).then(unwrap)
  ]);
  const [jobRows, internshipRows, companies] = await Promise.all([
    lookup(TABLE.Job, jobs.map(row => row.job)), lookup(TABLE.Internship, internships.map(row => row.internship)),
    lookup(TABLE.Company, [...new Set([...jobs, ...internships].map(row => row.company))])
  ]);
  const titles = new Map([...jobRows, ...internshipRows].map(row => [row.id, row.title]));
  const companyNames = new Map(companies.map(row => [row.id, row.name]));
  const items = [...jobs.map(row => ({ _id: row.id, kind: 'Job', title: titles.get(row.job) || '(removed)', company: companyNames.get(row.company),
    status: row.status, note: row.statusNote, createdAt: row.createdAt })),
  ...internships.map(row => ({ _id: row.id, kind: 'Internship', title: titles.get(row.internship) || '(removed)', company: companyNames.get(row.company),
    status: row.status, note: row.statusNote, createdAt: row.createdAt }))].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ items });
});

exports.myRegistrations = asyncHandler(async (req, res) => {
  const registrations = unwrap(await client().from(TABLE.TrainingRegistration).select('*').eq('student', req.user._id).order('createdAt', { ascending: false }));
  const programs = await lookup(TABLE.TrainingProgram, registrations.map(row => row.program));
  const byId = new Map(programs.map(row => [row.id, row]));
  res.json({ items: registrations.map(row => {
    const program = byId.get(row.program);
    return { _id: row.id, title: program ? program.title : '(removed)', weeks: program && program.durationWeeks,
      fee: program && program.fee, status: row.status, createdAt: row.createdAt };
  }) });
});

exports.saveJob = asyncHandler(async (req, res) => {
  const job = unwrap(await client().from(TABLE.Job).select('id').eq('id', req.params.id).maybeSingle());
  if (!job) return res.status(404).json({ message: 'Job not found.' });
  unwrap(await client().from(TABLE.SavedJob).upsert({ user: req.user._id, job: req.params.id }, { onConflict: 'user,job', ignoreDuplicates: true }));
  res.status(201).json({ message: 'Job saved to favourites.' });
});
exports.unsaveJob = asyncHandler(async (req, res) => {
  unwrap(await client().from(TABLE.SavedJob).delete().eq('user', req.user._id).eq('job', req.params.id));
  res.json({ message: 'Removed from favourites.' });
});
exports.savedJobs = asyncHandler(async (req, res) => {
  const saved = unwrap(await client().from(TABLE.SavedJob).select('*').eq('user', req.user._id).order('createdAt', { ascending: false }));
  const jobs = await lookup(TABLE.Job, saved.map(row => row.job));
  const companies = await lookup(TABLE.Company, [...new Set(jobs.map(row => row.company))]);
  const companyNames = new Map(companies.map(row => [row.id, row.name]));
  const jobMap = new Map(jobs.map(job => [job.id, job]));
  res.json({ items: saved.map(row => jobMap.get(row.job)).filter(Boolean)
    .map(job => ({ _id: job.id, title: job.title, company: companyNames.get(job.company), location: job.location, deadline: job.deadline })) });
});
exports.interviews = asyncHandler(async (req, res) => {
  const items = unwrap(await client().from(TABLE.Interview).select('*').eq('candidate', req.user._id).order('scheduledAt', { ascending: false }));
  const companies = await lookup(TABLE.Company, [...new Set(items.map(row => row.company))]);
  const names = new Map(companies.map(row => [row.id, row.name]));
  res.json({ items: items.map(row => ({ _id: row.id, title: row.title, company: names.get(row.company), scheduledAt: row.scheduledAt,
    mode: row.mode, location: row.location, notes: row.notes })) });
});
