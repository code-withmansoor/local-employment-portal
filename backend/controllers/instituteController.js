const path = require('path');
const fs = require('fs');
const asyncHandler = require('../middleware/asyncHandler');
const crud = require('./crud');
const TABLE = require('../models');
const { client, unwrap, apiRows, update } = require('../services/db');
const { pick, notify } = require('../services/helpers');

const scopedPrograms = (req) => client().from(TABLE.TrainingProgram).select('id').eq('institute', req.institute._id).then(unwrap);

exports.training = crud(TABLE.TrainingProgram, { scope: req => ({ institute: req.institute._id }), arrays: ['skills'],
  extraCreate: () => ({ providerType: 'institute' }),
  fields: ['title', 'description', 'programType', 'category', 'eligibility', 'durationWeeks', 'fee', 'seats', 'location', 'registrationDeadline', 'startDate', 'status'] });

exports.getProfile = asyncHandler(async (req, res) => res.json({ institute: req.institute }));
exports.updateProfile = asyncHandler(async (req, res) => {
  const institute = await update(TABLE.TrainingInstitute, req.institute._id, pick(req.body,
    ['name', 'description', 'address', 'location', 'website', 'contactEmail', 'contactPhone', 'accreditation']));
  res.json({ institute, message: 'Institute profile updated.' });
});
exports.uploadLogo = asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a PNG, JPG or WEBP image (max 1 MB).' });
  const old = req.institute.logo;
  const institute = await update(TABLE.TrainingInstitute, req.institute._id, { logo: req.file.filename });
  if (old) fs.unlink(path.join(__dirname, '..', 'uploads', 'logos', old), () => {});
  res.json({ message: 'Logo updated.', logo: institute.logo });
});
exports.stats = asyncHandler(async (req, res) => {
  const institute = req.institute._id;
  const [all, live, programs] = await Promise.all([
    client().from(TABLE.TrainingProgram).select('id', { count: 'exact', head: true }).eq('institute', institute),
    client().from(TABLE.TrainingProgram).select('id', { count: 'exact', head: true }).eq('institute', institute).eq('status', 'active').eq('approval', 'approved'),
    client().from(TABLE.TrainingProgram).select('id').eq('institute', institute)
  ]);
  [all, live, programs].forEach(result => { if (result.error) unwrap(result); });
  const ids = programs.data.map(row => row.id);
  const [registrations, confirmed] = ids.length ? await Promise.all([
    client().from(TABLE.TrainingRegistration).select('id', { count: 'exact', head: true }).in('program', ids),
    client().from(TABLE.TrainingRegistration).select('id', { count: 'exact', head: true }).in('program', ids).eq('status', 'confirmed')
  ]) : [{ count: 0 }, { count: 0 }];
  if (registrations.error) unwrap(registrations); if (confirmed.error) unwrap(confirmed);
  res.json({ stats: { totalPrograms: all.count || 0, livePrograms: live.count || 0,
    totalRegistrations: registrations.count || 0, confirmedStudents: confirmed.count || 0 }, verification: req.institute.verification });
});
exports.registrations = asyncHandler(async (req, res) => {
  const programs = await scopedPrograms(req), ids = programs.map(row => row.id);
  const regs = ids.length ? unwrap(await client().from(TABLE.TrainingRegistration).select('*').in('program', ids).order('createdAt', { ascending: false })) : [];
  const studentIds = [...new Set(regs.map(row => row.student))];
  const [students, fullPrograms] = await Promise.all([
    studentIds.length ? client().from(TABLE.User).select('id,name,email,phone').in('id', studentIds).then(unwrap) : [],
    ids.length ? client().from(TABLE.TrainingProgram).select('id,title').in('id', ids).then(unwrap) : []
  ]);
  const studentMap = new Map(students.map(row => [row.id, row])), programMap = new Map(fullPrograms.map(row => [row.id, row]));
  res.json({ items: regs.map(reg => ({ _id: reg.id, student: studentMap.get(reg.student)?.name, email: studentMap.get(reg.student)?.email,
    phone: studentMap.get(reg.student)?.phone, program: programMap.get(reg.program)?.title, status: reg.status, createdAt: reg.createdAt })) });
});
exports.setRegistrationStatus = asyncHandler(async (req, res) => {
  const programs = await scopedPrograms(req), ids = programs.map(row => row.id);
  const reg = ids.length ? unwrap(await client().from(TABLE.TrainingRegistration).select('*').eq('id', req.params.id).in('program', ids).maybeSingle()) : null;
  if (!reg) return res.status(404).json({ message: 'Registration not found.' });
  const [changed, program] = await Promise.all([
    update(TABLE.TrainingRegistration, reg.id, { status: req.body.status }),
    client().from(TABLE.TrainingProgram).select('title').eq('id', reg.program).single().then(unwrap)
  ]);
  await notify(reg.student, 'Training registration update', `Your registration for "${program.title}" is now: ${changed.status}.`, 'training');
  res.json({ message: 'Registration ' + changed.status + '.' });
});
