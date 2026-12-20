const asyncHandler = require('../middleware/asyncHandler');
const TABLE = require('../models');
const { client, unwrap, apiRow, apiRows, insert, update, remove } = require('../services/db');
const { notify, getSettings, pick } = require('../services/helpers');

async function count(table, filters = {}) {
  let query = client().from(table).select('id', { count: 'exact', head: true });
  for (const [field, value] of Object.entries(filters)) query = query.eq(field, value);
  const result = await query; if (result.error) unwrap(result); return result.count || 0;
}
async function loadByIds(table, ids, columns = '*') {
  return ids.length ? unwrap(await client().from(table).select(columns).in('id', ids)) : [];
}

exports.stats = asyncHandler(async (req, res) => {
  const [users, students, ceos, hrs, institutes, companies, pendingCompanies, pendingInstitutes, jobs, pendingJobs,
    internships, training, drives, applications, internshipApplications, openReports, blocked, pendingInternships, pendingTraining, pendingDrives, grouped] = await Promise.all([
    count(TABLE.User), count(TABLE.User, { role: 'student' }), count(TABLE.User, { role: 'ceo' }), count(TABLE.User, { role: 'hr' }),
    count(TABLE.TrainingInstitute), count(TABLE.Company), count(TABLE.Company, { verification: 'pending' }),
    count(TABLE.TrainingInstitute, { verification: 'pending' }), count(TABLE.Job), count(TABLE.Job, { approval: 'pending' }),
    count(TABLE.Internship), count(TABLE.TrainingProgram), count(TABLE.CampusDrive), count(TABLE.JobApplication), count(TABLE.InternshipApplication),
    count(TABLE.Report, { status: 'open' }), count(TABLE.User, { isBlocked: true }), count(TABLE.Internship, { approval: 'pending' }),
    count(TABLE.TrainingProgram, { approval: 'pending' }), count(TABLE.CampusDrive, { approval: 'pending' }),
    client().from(TABLE.JobApplication).select('status')
  ]);
  if (grouped.error) unwrap(grouped);
  const applicationCounts = new Map();
  grouped.data.forEach(row => applicationCounts.set(row.status, (applicationCounts.get(row.status) || 0) + 1));
  const applicationsByStatus = [...applicationCounts].map(([status, n]) => ({ _id: status, n }));
  res.json({ stats: { users, students, ceos, hrs, institutes, companies, pendingCompanies, pendingInstitutes, jobs, pendingJobs,
    internships, training, drives, applications: applications + internshipApplications, openReports, blockedUsers: blocked, pendingInternships, pendingTraining, pendingDrives },
  applicationsByStatus });
});

exports.users = asyncHandler(async (req, res) => {
  let query = client().from(TABLE.User).select('id,name,email,role,phone,company,institute,isBlocked,createdAt').order('createdAt', { ascending: false }).limit(500);
  if (req.query.role) query = query.eq('role', req.query.role);
  if (req.query.q) {
    const term = String(req.query.q).replace(/[\\%_,()*]/g, '\\$&');
    query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%`);
  }
  const users = unwrap(await query);
  const [companies, institutes] = await Promise.all([
    loadByIds(TABLE.Company, [...new Set(users.map(u => u.company).filter(Boolean))], 'id,name'),
    loadByIds(TABLE.TrainingInstitute, [...new Set(users.map(u => u.institute).filter(Boolean))], 'id,name')
  ]);
  const companyMap = new Map(companies.map(row => [row.id, row.name])), instituteMap = new Map(institutes.map(row => [row.id, row.name]));
  res.json({ items: users.map(u => ({ _id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone,
    isBlocked: u.isBlocked, createdAt: u.createdAt, organisation: companyMap.get(u.company) || instituteMap.get(u.institute) || '' })) });
});
exports.blockUser = asyncHandler(async (req, res) => {
  const u = apiRow(unwrap(await client().from(TABLE.User).select('id,role').eq('id', req.params.id).maybeSingle()));
  if (!u) return res.status(404).json({ message: 'User not found.' });
  if (u.role === 'admin') return res.status(400).json({ message: 'Administrators cannot be blocked. Remove admin rights first.' });
  const blocked = req.body.blocked === true || req.body.blocked === 'true';
  await update(TABLE.User, u._id, { isBlocked: blocked });
  res.json({ message: blocked ? 'User blocked.' : 'User unblocked.' });
});
exports.setRole = asyncHandler(async (req, res) => {
  const u = apiRow(unwrap(await client().from(TABLE.User).select('id,role').eq('id', req.params.id).maybeSingle()));
  if (!u) return res.status(404).json({ message: 'User not found.' });
  if (String(u._id) === String(req.user._id)) return res.status(400).json({ message: 'You cannot change your own role.' });
  let values;
  if (req.body.makeAdmin === true || req.body.makeAdmin === 'true') values = { role: 'admin', company: null, institute: null };
  else if (u.role === 'admin') values = { role: 'student' };
  else return res.status(400).json({ message: 'This user is not an administrator.' });
  await update(TABLE.User, u._id, values);
  res.json({ message: values.role === 'admin' ? 'User is now an administrator.' : 'Admin rights removed.' });
});
exports.deleteUser = asyncHandler(async (req, res) => {
  const u = apiRow(unwrap(await client().from(TABLE.User).select('id,role').eq('id', req.params.id).maybeSingle()));
  if (!u) return res.status(404).json({ message: 'User not found.' });
  if (u.role === 'admin') return res.status(400).json({ message: 'Remove admin rights before deleting this user.' });
  if (u.role === 'ceo') return res.status(400).json({ message: 'Delete the company from the Companies section instead.' });
  await remove(TABLE.User, u._id);
  res.json({ message: 'User deleted.' });
});

const RESOURCES = {
  jobs: { table: TABLE.Job, kind: 'approval', joins: { company: [TABLE.Company, 'name'] } },
  internships: { table: TABLE.Internship, kind: 'approval', joins: { company: [TABLE.Company, 'name'] } },
  training: { table: TABLE.TrainingProgram, kind: 'approval', joins: { company: [TABLE.Company, 'name'], institute: [TABLE.TrainingInstitute, 'name'] } },
  drives: { table: TABLE.CampusDrive, kind: 'approval', joins: { company: [TABLE.Company, 'name'] } },
  companies: { table: TABLE.Company, kind: 'verification', joins: { owner: [TABLE.User, 'name,email'] } },
  institutes: { table: TABLE.TrainingInstitute, kind: 'verification', joins: { owner: [TABLE.User, 'name,email'] } },
  applications: { table: TABLE.JobApplication, kind: 'none', joins: { applicant: [TABLE.User, 'name,email'], job: [TABLE.Job, 'title'], company: [TABLE.Company, 'name'] } },
  'internship-applications': { table: TABLE.InternshipApplication, kind: 'none', joins: { applicant: [TABLE.User, 'name,email'], internship: [TABLE.Internship, 'title'], company: [TABLE.Company, 'name'] } },
  registrations: { table: TABLE.TrainingRegistration, kind: 'none', joins: { student: [TABLE.User, 'name,email'], program: [TABLE.TrainingProgram, 'title'] } }
};
async function attachJoins(rows, joins) {
  const result = apiRows(rows);
  for (const [field, [table, columns]] of Object.entries(joins)) {
    const records = await loadByIds(table, [...new Set(rows.map(row => row[field]).filter(Boolean))], 'id,' + columns);
    const map = new Map(records.map(row => [row.id, Object.fromEntries(columns.split(',').map(col => [col, row[col]]).concat([['_id', row.id]]))]));
    result.forEach(row => { row[field] = map.get(row[field]) || null; });
  }
  return result;
}
function getResource(req, res) {
  const resource = RESOURCES[req.params.resource];
  if (!resource) { res.status(404).json({ message: 'Unknown resource.' }); return null; }
  return resource;
}
exports.list = asyncHandler(async (req, res) => {
  const resource = getResource(req, res); if (!resource) return;
  let query = client().from(resource.table).select('*').order('createdAt', { ascending: false }).limit(500);
  if (req.query.status && resource.kind !== 'none') query = query.eq(resource.kind, req.query.status);
  const rows = unwrap(await query);
  res.json({ items: await attachJoins(rows, resource.joins) });
});
exports.moderate = asyncHandler(async (req, res) => {
  const resource = getResource(req, res); if (!resource) return;
  if (resource.kind === 'none') return res.status(400).json({ message: 'This resource cannot be moderated.' });
  const doc = apiRow(unwrap(await client().from(resource.table).select('*').eq('id', req.params.id).maybeSingle()));
  if (!doc) return res.status(404).json({ message: 'Not found.' });
  const allowed = resource.kind === 'approval' ? ['pending', 'approved', 'rejected'] : ['pending', 'verified', 'rejected'];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ message: 'Invalid status.' });
  const values = { [resource.kind]: req.body.status };
  if (resource.kind === 'verification') values.verificationNote = req.body.note || null;
  if (req.params.resource === 'companies' && req.body.blocked !== undefined) values.isBlocked = req.body.blocked === true || req.body.blocked === 'true';
  const changed = await update(resource.table, doc._id, values);
  const ownerId = doc.owner || doc.postedBy;
  if (ownerId) await notify(ownerId, resource.kind === 'verification' ? 'Verification ' + changed.verification : 'Posting ' + changed.approval,
    `"${doc.name || doc.title}" was marked ${req.body.status} by the administrator.${req.body.note ? ' Note: ' + req.body.note : ''}`, 'verification');
  res.json({ message: 'Marked as ' + req.body.status + '.' });
});
exports.block = asyncHandler(async (req, res) => {
  const company = apiRow(unwrap(await client().from(TABLE.Company).select('id').eq('id', req.params.id).maybeSingle()));
  if (!company) return res.status(404).json({ message: 'Company not found.' });
  const isBlocked = req.body.blocked === true || req.body.blocked === 'true';
  await update(TABLE.Company, company._id, { isBlocked });
  res.json({ message: isBlocked ? 'Company blocked; its postings are hidden.' : 'Company unblocked.' });
});
exports.remove = asyncHandler(async (req, res) => {
  const resource = getResource(req, res); if (!resource) return;
  const row = apiRow(unwrap(await client().from(resource.table).select('*').eq('id', req.params.id).maybeSingle()));
  if (!row) return res.status(404).json({ message: 'Not found.' });
  if (req.params.resource === 'companies') {
    const owners = unwrap(await client().from(TABLE.User).select('id').eq('company', row._id).in('role', ['ceo', 'hr']));
    await remove(TABLE.Company, row._id);
    if (owners.length) unwrap(await client().from(TABLE.User).delete().in('id', owners.map(owner => owner.id)));
  } else if (req.params.resource === 'institutes') {
    const owners = unwrap(await client().from(TABLE.User).select('id').eq('institute', row._id).eq('role', 'institute'));
    await remove(TABLE.TrainingInstitute, row._id);
    if (owners.length) unwrap(await client().from(TABLE.User).delete().in('id', owners.map(owner => owner.id)));
  } else await remove(resource.table, row._id);
  res.json({ message: 'Deleted.' });
});

exports.reports = asyncHandler(async (req, res) => {
  let query = client().from(TABLE.Report).select('*').order('createdAt', { ascending: false }).limit(500);
  if (req.query.status) query = query.eq('status', req.query.status);
  const rows = unwrap(await query);
  res.json({ items: await attachJoins(rows, { reporter: [TABLE.User, 'name,email'] }) });
});
exports.updateReport = asyncHandler(async (req, res) => {
  if (!['open', 'resolved', 'dismissed'].includes(req.body.status)) return res.status(400).json({ message: 'Invalid status.' });
  const row = apiRow(unwrap(await client().from(TABLE.Report).select('id').eq('id', req.params.id).maybeSingle()));
  if (!row) return res.status(404).json({ message: 'Report not found.' });
  const changed = await update(TABLE.Report, row._id, { status: req.body.status, adminNote: req.body.adminNote || null });
  res.json({ message: 'Report ' + changed.status + '.' });
});
exports.categories = {
  list: asyncHandler(async (req, res) => res.json({ items: apiRows(unwrap(await client().from(TABLE.Category).select('*').order('type').order('name'))) })),
  create: asyncHandler(async (req, res) => res.status(201).json({ item: await insert(TABLE.Category, pick(req.body, ['name', 'type'])), message: 'Category added.' })),
  update: asyncHandler(async (req, res) => {
    const category = await update(TABLE.Category, req.params.id, pick(req.body, ['name', 'type']));
    if (!category) return res.status(404).json({ message: 'Not found.' });
    res.json({ item: category, message: 'Category updated.' });
  }),
  remove: asyncHandler(async (req, res) => {
    await remove(TABLE.Category, req.params.id);
    res.json({ message: 'Category deleted.' });
  })
};
exports.getSettings = asyncHandler(async (req, res) => res.json({ settings: await getSettings() }));
exports.putSettings = asyncHandler(async (req, res) => {
  const keys = ['siteName', 'tagline', 'contactEmail', 'contactPhone', 'address', 'autoApprovePostings'];
  for (const key of keys) if (req.body[key] !== undefined) {
    const value = key === 'autoApprovePostings' ? (req.body[key] === true || req.body[key] === 'true') : String(req.body[key]).slice(0, 300);
    unwrap(await client().from(TABLE.Setting).upsert({ key, value, updatedAt: new Date().toISOString() }, { onConflict: 'key' }));
  }
  res.json({ settings: await getSettings(), message: 'Settings saved.' });
});
