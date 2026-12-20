const asyncHandler = require('../middleware/asyncHandler');
const TABLE = require('../models');
const { client, unwrap, apiRow, apiRows, insert, count } = require('../services/db');
const { toArray, paginate, visibleCompanyIds, getSettings } = require('../services/helpers');

const escapeLike = value => String(value).replace(/[\\%_,()]/g, '\\$&');
const pattern = value => `%${escapeLike(value)}%`;
function addTextFilters(query, q, fields) {
  if (q.q) query = query.or(fields.map(field => `${field}.ilike.${pattern(q.q)}`).join(','));
  if (q.location) query = query.ilike('location', pattern(q.location));
  if (q.skills) query = query.overlaps('skills', toArray(q.skills));
  return query;
}
function ordering(sort, map, fallback) {
  return map[sort] || fallback;
}
async function run(query, params, sortMap, defaultSort) {
  const { page, limit, skip } = paginate(params);
  const sort = ordering(params.sort, sortMap, defaultSort);
  query = query.order(sort.field, { ascending: sort.ascending }).range(skip, skip + limit - 1);
  const result = await query;
  const rows = unwrap(result);
  return { items: rows.map(apiRow), total: result.count || 0, page, pages: Math.max(Math.ceil((result.count || 0) / limit), 1) };
}
const liveCompanyIds = async () => await visibleCompanyIds();

exports.jobs = asyncHandler(async (req, res) => {
  const q = req.query, ids = await liveCompanyIds();
  let query = client().from(TABLE.Job).select('*,company:companies(id,name,logo,location)', { count: 'exact' })
    .eq('status', 'active').eq('approval', 'approved').gte('deadline', new Date(new Date().setHours(0, 0, 0, 0)).toISOString());
  if (!ids.length) query = query.eq('company', '00000000-0000-0000-0000-000000000000');
  else query = query.in('company', ids);
  query = addTextFilters(query, q, ['title', 'description']);
  if (q.skills) query = query.overlaps('skills', toArray(q.skills));
  if (q.category) query = query.ilike('category', escapeLike(q.category));
  if (q.type) query = query.eq('jobType', q.type);
  if (q.qualification) query = query.ilike('qualification', pattern(q.qualification));
  if (q.experience !== undefined && q.experience !== '') query = query.lte('experience', Number(q.experience));
  if (q.minSalary) query = query.gte('salaryMax', Number(q.minSalary));
  if (q.maxSalary) query = query.lte('salaryMin', Number(q.maxSalary));
  res.json(await run(query, q, { latest: { field: 'createdAt' }, salary: { field: 'salaryMax', ascending: false },
    deadline: { field: 'deadline' }, title: { field: 'title' } }, { field: 'createdAt', ascending: false }));
});

exports.job = asyncHandler(async (req, res) => {
  const ids = await liveCompanyIds();
  let query = client().from(TABLE.Job).select('*,company:companies(id,name,logo,location,website,industry,description)').eq('id', req.params.id)
    .eq('approval', 'approved').eq('status', 'active');
  query = ids.length ? query.in('company', ids) : query.eq('company', '00000000-0000-0000-0000-000000000000');
  const job = apiRow(unwrap(await query.maybeSingle()));
  if (!job) return res.status(404).json({ message: 'Job not found or no longer available.' });
  res.json({ job });
});
exports.internships = asyncHandler(async (req, res) => {
  const q = req.query, ids = await liveCompanyIds();
  let query = client().from(TABLE.Internship).select('*,company:companies(id,name,logo,location)', { count: 'exact' })
    .eq('status', 'active').eq('approval', 'approved').gte('deadline', new Date(new Date().setHours(0, 0, 0, 0)).toISOString());
  query = ids.length ? query.in('company', ids) : query.eq('company', '00000000-0000-0000-0000-000000000000');
  query = addTextFilters(query, q, ['title', 'description']);
  if (q.minStipend) query = query.gte('stipend', Number(q.minStipend));
  res.json(await run(query, q, { latest: { field: 'createdAt' }, stipend: { field: 'stipend', ascending: false },
    deadline: { field: 'deadline' } }, { field: 'createdAt', ascending: false }));
});
exports.internship = asyncHandler(async (req, res) => {
  const ids = await liveCompanyIds();
  let query = client().from(TABLE.Internship).select('*,company:companies(id,name,logo,location,website,description)').eq('id', req.params.id)
    .eq('approval', 'approved').eq('status', 'active');
  query = ids.length ? query.in('company', ids) : query.eq('company', '00000000-0000-0000-0000-000000000000');
  const internship = apiRow(unwrap(await query.maybeSingle()));
  if (!internship) return res.status(404).json({ message: 'Internship not found.' });
  res.json({ internship });
});

async function trainingFilter() {
  const [companyIds, institutes] = await Promise.all([
    liveCompanyIds(), client().from(TABLE.TrainingInstitute).select('id').eq('verification', 'verified').then(unwrap)
  ]);
  return { companyIds, instituteIds: institutes.map(row => row.id) };
}
function providerFilter(companyIds, instituteIds) {
  if (!companyIds.length && !instituteIds.length) return null;
  const clauses = [];
  if (companyIds.length) clauses.push(`and(providerType.eq.company,company.in.(${companyIds.join(',')}))`);
  if (instituteIds.length) clauses.push(`and(providerType.eq.institute,institute.in.(${instituteIds.join(',')}))`);
  return clauses.length === 1 ? clauses[0] : `or(${clauses.join(',')})`;
}
function applyProviderFilter(query, companyIds, instituteIds, search) {
  const provider = providerFilter(companyIds, instituteIds);
  if (!provider) return query.eq('id', '00000000-0000-0000-0000-000000000000');
  if (search) return query.or(`and(${provider},or(title.ilike.${pattern(search)},description.ilike.${pattern(search)}))`);
  return query.or(provider);
}
exports.training = asyncHandler(async (req, res) => {
  const q = req.query, providers = await trainingFilter();
  let query = client().from(TABLE.TrainingProgram).select('*,company:companies(id,name,logo),institute:training_institutes(id,name,logo)', { count: 'exact' })
    .eq('status', 'active').eq('approval', 'approved')
    .gte('registrationDeadline', new Date(new Date().setHours(0, 0, 0, 0)).toISOString());
  query = applyProviderFilter(query, providers.companyIds, providers.instituteIds, q.q);
  if (q.location) query = query.ilike('location', pattern(q.location));
  if (q.programType) query = query.eq('programType', q.programType);
  if (q.fee === 'free') query = query.eq('fee', 0);
  if (q.fee === 'paid') query = query.gt('fee', 0);
  res.json(await run(query, q, { latest: { field: 'createdAt' }, fee: { field: 'fee' },
    deadline: { field: 'registrationDeadline' } }, { field: 'createdAt', ascending: false }));
});
exports.trainingOne = asyncHandler(async (req, res) => {
  const providers = await trainingFilter();
  let query = client().from(TABLE.TrainingProgram).select('*,company:companies(id,name,logo),institute:training_institutes(id,name,logo,address,contactPhone,contactEmail)')
    .eq('id', req.params.id).eq('status', 'active').eq('approval', 'approved')
    .gte('registrationDeadline', new Date(new Date().setHours(0, 0, 0, 0)).toISOString());
  query = applyProviderFilter(query, providers.companyIds, providers.instituteIds);
  const program = apiRow(unwrap(await query.maybeSingle()));
  if (!program) return res.status(404).json({ message: 'Training program not found.' });
  res.json({ program });
});
exports.campus = asyncHandler(async (req, res) => {
  const q = req.query, ids = await liveCompanyIds();
  let query = client().from(TABLE.CampusDrive).select('*,company:companies(id,name,logo)', { count: 'exact' })
    .eq('status', 'active').eq('approval', 'approved');
  query = ids.length ? query.in('company', ids) : query.eq('company', '00000000-0000-0000-0000-000000000000');
  if (q.q) query = query.or(`title.ilike.${pattern(q.q)},collegeName.ilike.${pattern(q.q)}`);
  res.json(await run(query, q, { latest: { field: 'createdAt', ascending: false }, date: { field: 'driveDate' } },
    { field: 'driveDate' }));
});
exports.companies = asyncHandler(async (req, res) => {
  let query = client().from(TABLE.Company).select('*', { count: 'exact' }).eq('verification', 'verified').eq('isBlocked', false);
  if (req.query.q) query = query.ilike('name', pattern(req.query.q));
  if (req.query.industry) query = query.ilike('industry', pattern(req.query.industry));
  if (req.query.location) query = query.ilike('location', pattern(req.query.location));
  res.json(await run(query, req.query, { name: { field: 'name' }, latest: { field: 'createdAt', ascending: false } },
    { field: 'name' }));
});
exports.company = asyncHandler(async (req, res) => {
  const company = apiRow(unwrap(await client().from(TABLE.Company).select('*').eq('id', req.params.id)
    .eq('verification', 'verified').eq('isBlocked', false).maybeSingle()));
  if (!company) return res.status(404).json({ message: 'Company not found.' });
  const cutoff = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  const [jobs, internships] = await Promise.all([
    client().from(TABLE.Job).select('*').eq('company', company._id).eq('status', 'active').eq('approval', 'approved').gte('deadline', cutoff).order('createdAt', { ascending: false }).limit(20),
    client().from(TABLE.Internship).select('*').eq('company', company._id).eq('status', 'active').eq('approval', 'approved').gte('deadline', cutoff).order('createdAt', { ascending: false }).limit(20)
  ]);
  if (jobs.error) unwrap(jobs); if (internships.error) unwrap(internships);
  res.json({ company, jobs: apiRows(jobs.data), internships: apiRows(internships.data) });
});
exports.categories = asyncHandler(async (req, res) => {
  let query = client().from(TABLE.Category).select('*').order('name');
  if (req.query.type) query = query.eq('type', req.query.type);
  res.json({ items: apiRows(unwrap(await query)) });
});
exports.stats = asyncHandler(async (req, res) => {
  const ids = await liveCompanyIds();
  const jobsQuery = client().from(TABLE.Job).select('id', { count: 'exact', head: true }).eq('status', 'active').eq('approval', 'approved');
  const internsQuery = client().from(TABLE.Internship).select('id', { count: 'exact', head: true }).eq('status', 'active').eq('approval', 'approved');
  if (ids.length) { jobsQuery.in('company', ids); internsQuery.in('company', ids); }
  else { jobsQuery.eq('company', '00000000-0000-0000-0000-000000000000'); internsQuery.eq('company', '00000000-0000-0000-0000-000000000000'); }
  const [jobs, companies, students, programs, internships] = await Promise.all([
    jobsQuery, count(TABLE.Company, { verification: 'verified', isBlocked: false }), count(TABLE.User, { role: 'student' }),
    count(TABLE.TrainingProgram, { status: 'active', approval: 'approved' }), internsQuery
  ]);
  if (jobs.error) unwrap(jobs); if (internships.error) unwrap(internships);
  res.json({ jobs: jobs.count || 0, companies, students, programs, internships: internships.count || 0 });
});
exports.settings = asyncHandler(async (req, res) => res.json({ settings: await getSettings() }));
exports.contact = asyncHandler(async (req, res) => {
  await insert(TABLE.Report, { type: 'contact', name: req.body.name, email: req.body.email, subject: req.body.subject, reason: req.body.message });
  res.status(201).json({ message: 'Thank you! Your message has been sent to the administrator.' });
});
