// End-to-end API tests require a dedicated Supabase test project; its tables are cleared.
require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');
const configured = !!(process.env.TEST_SUPABASE_URL && process.env.TEST_SUPABASE_SERVICE_ROLE_KEY);
if (!configured) {
  test('Supabase API integration tests (set dedicated TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY)', { skip: true }, () => {});
} else {
process.env.SUPABASE_URL = process.env.TEST_SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
process.env.JWT_SECRET = 'test_secret_for_automated_tests_0123456789';
process.env.NODE_ENV = 'test';
const app = require('../backend/server');
const { connectDB } = require('../backend/config/db');
const { client, insert } = require('../backend/services/db');
const TABLE = require('../backend/models');
const bcrypt = require('bcryptjs');
let server, base;
const jar = () => { const j = { cookie: '' };
  j.req = async (method, url, body, opts = {}) => {
    const headers = { cookie: j.cookie };
    let payload;
    if (body instanceof FormData) payload = body; else if (body) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await fetch(base + url, { method, headers, body: payload, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) j.cookie = sc.split(';')[0].startsWith('token=;') ? '' : sc.split(';')[0];
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, body: ct.includes('json') ? await r.json() : await r.arrayBuffer() };
  };
  return j; };
const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
const pdf = () => { const f = new FormData(); f.append('resume', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'cv.pdf'); return f; };
const S = {}; // shared state

async function clearTestData() {
  const ordered = [TABLE.Setting, TABLE.Report, TABLE.Notification, TABLE.SavedJob, TABLE.Interview, TABLE.TrainingRegistration,
    TABLE.InternshipApplication, TABLE.JobApplication, TABLE.TrainingProgram, TABLE.CampusDrive, TABLE.Internship, TABLE.Job,
    TABLE.Category, TABLE.Company, TABLE.TrainingInstitute, TABLE.User];
  for (const table of ordered) {
    let query = client().from(table).delete();
    query = table === TABLE.Setting ? query.not('key', 'is', null) : query.neq('id', '00000000-0000-0000-0000-000000000000');
    const result = await query;
    if (result.error) throw new Error('Test cleanup failed for ' + table + ': ' + result.error.message);
  }
}
test.before(async () => {
  await connectDB();
  await clearTestData();
  await new Promise(r => { server = app.listen(0, r); }); base = 'http://127.0.0.1:' + server.address().port;
  await insert(TABLE.User, { name: 'Admin', email: 'admin@t.com', password: await bcrypt.hash('Admin@12345', 12), role: 'admin' });
});
test.after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  await clearTestData();
});

test('registration validation and duplicates', async () => {
  const a = jar();
  let r = await a.req('POST', '/api/auth/register', { name: 'X', email: 'bad', password: '123', role: 'student' });
  assert.equal(r.status, 400);
  r = await a.req('POST', '/api/auth/register', { name: 'X', email: 'x@t.com', password: 'Passw0rdd', role: 'admin' });
  assert.equal(r.status, 400, 'role admin must not be self-registered');
  S.student = jar(); S.student2 = jar(); S.ceo = jar(); S.ceo2 = jar(); S.inst = jar(); S.admin = jar();
  r = await S.student.req('POST', '/api/auth/register', { name: 'Stu One', email: 'stu1@t.com', password: 'Passw0rd1', role: 'student', phone: '555-0101', location: 'Mysuru' });
  assert.equal(r.status, 201); assert.equal(r.body.user.role, 'student'); assert.equal(r.body.user.password, undefined);
  r = await S.student2.req('POST', '/api/auth/register', { name: 'Stu Two', email: 'stu2@t.com', password: 'Passw0rd1', role: 'student', phone: '555-0102' }); assert.equal(r.status, 201);
  r = await S.ceo.req('POST', '/api/auth/register', { name: 'Ceo One', email: 'ceo1@t.com', password: 'Passw0rd1', role: 'ceo', companyName: 'Alpha Corp', location: 'Mysuru' });
  assert.equal(r.status, 201); assert.ok(r.body.user.company);
  r = await S.ceo2.req('POST', '/api/auth/register', { name: 'Ceo Two', email: 'ceo2@t.com', password: 'Passw0rd1', role: 'ceo', companyName: 'Beta Corp' }); assert.equal(r.status, 201);
  r = await S.inst.req('POST', '/api/auth/register', { name: 'Inst', email: 'inst@t.com', password: 'Passw0rd1', role: 'institute', instituteName: 'Beta Institute', location: 'Mysuru' });
  assert.equal(r.status, 201);
  r = await a.req('POST', '/api/auth/register', { name: 'Dup', email: 'stu1@t.com', password: 'Passw0rd1', role: 'student' });
  assert.equal(r.status, 409); assert.equal(r.body.message, 'Email already registered.');
  r = await a.req('POST', '/api/auth/register', { name: 'Dup Case', email: 'STU1@T.COM', password: 'Passw0rd1', role: 'student' });
  assert.equal(r.status, 409); assert.equal(r.body.message, 'Email already registered.');
  r = await a.req('POST', '/api/auth/register', { name: 'Dup Phone', email: 'new-phone-email@t.com', password: 'Passw0rd1', role: 'student', phone: '5550101' });
  assert.equal(r.status, 409); assert.equal(r.body.message, 'Phone number already registered.');
});

test('login, me, logout, invalid login', async () => {
  const j = jar();
  assert.equal((await j.req('POST', '/api/auth/login', { email: 'stu1@t.com', password: 'wrongpass1' })).status, 401);
  let r = await j.req('POST', '/api/auth/login', { email: 'stu1@t.com', password: 'Passw0rd1' }); assert.equal(r.status, 200);
  assert.equal((await j.req('GET', '/api/auth/me')).body.user.email, 'stu1@t.com');
  await j.req('POST', '/api/auth/logout'); assert.equal((await j.req('GET', '/api/auth/me')).status, 401);
  r = await S.admin.req('POST', '/api/auth/login', { email: 'admin@t.com', password: 'Admin@12345' }); assert.equal(r.body.user.role, 'admin');
});

test('role-based access control', async () => {
  assert.equal((await jar().req('GET', '/api/company/jobs')).status, 401);
  assert.equal((await S.student.req('GET', '/api/company/jobs')).status, 403);
  assert.equal((await S.student.req('GET', '/api/admin/stats')).status, 403);
  assert.equal((await S.ceo.req('GET', '/api/admin/users')).status, 403);
  assert.equal((await S.ceo.req('GET', '/api/student/applications')).status, 403);
  assert.equal((await S.inst.req('GET', '/api/company/stats')).status, 403);
});

test('job is hidden until company verified and job approved; then searchable', async () => {
  let r = await S.ceo.req('POST', '/api/company/jobs', { title: 'Bad' }); assert.equal(r.status, 400);
  r = await S.ceo.req('POST', '/api/company/jobs', { title: 'Welder', description: 'Weld parts', location: 'Mysuru', deadline: day(10), skills: 'welding, safety',
    salaryMin: 15000, salaryMax: 25000, vacancies: 2, experience: 1, jobType: 'full-time', category: 'Manufacturing', qualification: 'ITI' });
  assert.equal(r.status, 201); S.job = r.body.item._id; assert.deepEqual(r.body.item.skills, ['welding', 'safety']); assert.equal(r.body.item.approval, 'pending');
  r = await jar().req('GET', '/api/public/jobs'); assert.equal(r.body.total, 0);
  r = await S.admin.req('GET', '/api/admin/companies'); S.company = r.body.items.find(c => c.name === 'Alpha Corp')._id;
  r = await S.admin.req('PATCH', '/api/admin/jobs/' + S.job + '/status', { status: 'approved' }); assert.equal(r.status, 200);
  r = await jar().req('GET', '/api/public/jobs'); assert.equal(r.body.total, 0, 'unverified company jobs stay hidden');
  assert.equal((await S.admin.req('PATCH', '/api/admin/companies/' + S.company + '/status', { status: 'verified' })).status, 200);
  const pub = jar();
  r = await pub.req('GET', '/api/public/jobs'); assert.equal(r.body.total, 1);
  assert.equal((await pub.req('GET', '/api/public/jobs?location=mys')).body.total, 1);
  assert.equal((await pub.req('GET', '/api/public/jobs?location=delhi')).body.total, 0);
  assert.equal((await pub.req('GET', '/api/public/jobs?skills=welding')).body.total, 1);
  assert.equal((await pub.req('GET', '/api/public/jobs?skills=python')).body.total, 0);
  assert.equal((await pub.req('GET', '/api/public/jobs?minSalary=20000&maxSalary=30000')).body.total, 1);
  assert.equal((await pub.req('GET', '/api/public/jobs?minSalary=90000')).body.total, 0);
  assert.equal((await pub.req('GET', '/api/public/jobs?experience=0')).body.total, 0);
  assert.equal((await pub.req('GET', '/api/public/jobs?experience=2&type=full-time&category=manufacturing&qualification=iti')).body.total, 1);
  assert.equal((await pub.req('GET', '/api/public/jobs?q=weld&sort=salary&page=1&limit=5')).body.pages, 1);
  assert.equal((await pub.req('GET', '/api/public/jobs/' + S.job)).body.job.title, 'Welder');
  assert.equal((await pub.req('GET', '/api/public/companies')).body.total, 1);
});

test('job edit and delete are scoped to the owning company', async () => {
  let r = await S.ceo2.req('PUT', '/api/company/jobs/' + S.job, { title: 'Hacked' }); assert.equal(r.status, 404);
  r = await S.ceo2.req('DELETE', '/api/company/jobs/' + S.job); assert.equal(r.status, 404);
  r = await S.ceo.req('PUT', '/api/company/jobs/' + S.job, { title: 'Senior Welder' }); assert.equal(r.body.item.title, 'Senior Welder');
  r = await S.ceo.req('POST', '/api/company/jobs', { title: 'Temp', description: 'x', location: 'Y', deadline: day(3) });
  const id = r.body.item._id; assert.equal((await S.ceo.req('DELETE', '/api/company/jobs/' + id)).status, 200);
  assert.equal((await S.ceo.req('GET', '/api/company/jobs')).body.items.length, 1);
  assert.equal((await S.ceo2.req('GET', '/api/company/jobs')).body.items.length, 0);
});

test('resume upload validation, application, duplicate, saved jobs', async () => {
  let r = await S.student.req('POST', '/api/student/jobs/' + S.job + '/apply', {}); assert.equal(r.status, 400, 'resume required first');
  const bad = new FormData(); bad.append('resume', new Blob(['hi'], { type: 'text/plain' }), 'x.txt');
  assert.equal((await S.student.req('POST', '/api/student/resume', bad)).status, 400);
  const exe = new FormData(); exe.append('resume', new Blob(['MZ'], { type: 'application/pdf' }), 'virus.exe');
  assert.equal((await S.student.req('POST', '/api/student/resume', exe)).status, 400);
  assert.equal((await S.student.req('POST', '/api/student/resume', pdf())).status, 200);
  assert.equal((await S.student2.req('POST', '/api/student/resume', pdf())).status, 200);
  r = await S.student.req('POST', '/api/student/jobs/' + S.job + '/apply', { coverLetter: 'Hire me' }); assert.equal(r.status, 201);
  assert.equal((await S.student.req('POST', '/api/student/jobs/' + S.job + '/apply', {})).status, 409);
  assert.equal((await S.student.req('POST', '/api/student/saved/' + S.job)).status, 201);
  assert.equal((await S.student.req('GET', '/api/student/saved')).body.items.length, 1);
  assert.equal((await S.student.req('DELETE', '/api/student/saved/' + S.job)).status, 200);
  assert.equal((await S.student.req('GET', '/api/student/applications')).body.items[0].status, 'applied');
  assert.equal((await S.ceo.req('GET', '/api/notifications')).body.unread >= 1, true, 'company notified');
});

test('recruitment: view, secure resume, shortlist, interview, select', async () => {
  let r = await S.ceo.req('GET', '/api/company/applications'); assert.equal(r.body.items.length, 1);
  const app = r.body.items[0]; S.app = app._id; S.stuId = app.applicantId;
  assert.equal((await S.ceo.req('GET', '/api/company/applications/job/' + S.app)).body.application.applicant.email, 'stu1@t.com');
  assert.equal((await S.ceo2.req('GET', '/api/company/applications/job/' + S.app)).status, 404);
  assert.equal((await S.ceo.req('GET', '/api/files/resume/' + S.stuId)).status, 200, 'receiving company can download');
  assert.equal((await S.student.req('GET', '/api/files/resume/' + S.stuId)).status, 200, 'owner can download');
  assert.equal((await S.ceo2.req('GET', '/api/files/resume/' + S.stuId)).status, 403, 'other company blocked');
  assert.equal((await S.student2.req('GET', '/api/files/resume/' + S.stuId)).status, 403, 'other student blocked');
  assert.equal((await jar().req('GET', '/api/files/resume/' + S.stuId)).status, 401);
  assert.equal((await fetch(base + '/uploads/resumes/anything.pdf')).status === 200, false, 'resumes are not public');
  assert.equal((await S.ceo.req('PATCH', '/api/company/applications/job/' + S.app, { status: 'bogus' })).status, 400);
  assert.equal((await S.ceo.req('PATCH', '/api/company/applications/job/' + S.app, { status: 'shortlisted' })).status, 200);
  r = await S.ceo.req('POST', '/api/company/interviews', { applicationType: 'job', application: S.app, scheduledAt: day(5), mode: 'video', location: 'Meet link' });
  assert.equal(r.status, 201);
  assert.equal((await S.student.req('GET', '/api/student/interviews')).body.items.length, 1);
  assert.equal((await S.student.req('GET', '/api/student/applications')).body.items[0].status, 'interview');
  const notes = (await S.student.req('GET', '/api/notifications')).body; assert.ok(notes.unread >= 2);
  await S.student.req('PATCH', '/api/notifications/read-all'); assert.equal((await S.student.req('GET', '/api/notifications')).body.unread, 0);
  assert.equal((await S.ceo.req('PATCH', '/api/company/applications/job/' + S.app, { status: 'selected' })).status, 200);
  r = await S.ceo.req('GET', '/api/company/stats'); assert.equal(r.body.stats.selected, 1); assert.equal(r.body.stats.totalVacancies, 2); assert.equal(r.body.stats.totalApplications, 1);
  assert.equal((await S.ceo2.req('POST', '/api/company/notify', { userId: S.stuId, message: 'hi' })).status, 403);
});

test('HR manager: invite, company isolation, permissions', async () => {
  let r = await S.ceo.req('POST', '/api/company/hr', { name: 'Hr One', email: 'hr1@t.com', canPostJobs: true, canManageApplicants: false });
  assert.equal(r.status, 201); const temp = r.body.tempPassword; S.hrId = r.body.hr._id;
  S.hr = jar(); r = await S.hr.req('POST', '/api/auth/login', { email: 'hr1@t.com', password: temp }); assert.equal(r.status, 200); assert.equal(r.body.user.role, 'hr');
  assert.equal((await S.hr.req('GET', '/api/company/jobs')).body.items.length, 1, 'HR sees own company jobs');
  assert.equal((await S.hr.req('POST', '/api/company/jobs', { title: 'HR Job', description: 'd', location: 'Mysuru', deadline: day(9) })).status, 201);
  assert.equal((await S.hr.req('GET', '/api/company/applications')).status, 403, 'no applicant permission');
  assert.equal((await S.hr.req('GET', '/api/company/hr')).status, 403, 'HR cannot manage HR');
  assert.equal((await S.hr.req('PUT', '/api/company/profile', { name: 'Hijack' })).status, 403);
  assert.equal((await S.ceo2.req('GET', '/api/company/jobs')).body.items.length, 0);
  assert.equal((await S.ceo.req('PUT', '/api/company/hr/' + S.hrId, { canManageApplicants: true })).status, 200);
  assert.equal((await S.hr.req('GET', '/api/company/applications')).status, 200);
  assert.equal((await S.hr.req('PATCH', '/api/company/applications/job/' + S.app, { status: 'rejected' })).status, 200);
});

test('internships and training registration', async () => {
  let r = await S.ceo.req('POST', '/api/company/internships', { title: 'Design Intern', description: 'Learn', location: 'Mysuru', deadline: day(10), durationMonths: 3, stipend: 5000 });
  assert.equal(r.status, 201); S.intern = r.body.item._id;
  await S.admin.req('PATCH', '/api/admin/internships/' + S.intern + '/status', { status: 'approved' });
  assert.equal((await jar().req('GET', '/api/public/internships')).body.total, 1);
  assert.equal((await S.student.req('POST', '/api/student/internships/' + S.intern + '/apply', {})).status, 201);
  const internshipApplication = (await S.ceo.req('GET', '/api/company/applications?type=internship')).body.items[0];
  assert.ok(internshipApplication);
  assert.equal((await S.ceo.req('PATCH', '/api/company/applications/internship/' + internshipApplication._id, { status: 'selected' })).status, 200);
  r = await S.ceo.req('GET', '/api/company/stats');
  assert.equal(r.body.stats.totalApplications, 2);
  assert.equal(r.body.stats.selected, 2);

  r = await S.inst.req('POST', '/api/institute/training', { title: 'Tailoring', description: 'Learn tailoring', durationWeeks: 6, fee: 0, seats: 1, location: 'Mysuru', registrationDeadline: day(7), programType: 'vocational' });
  assert.equal(r.status, 201); S.train = r.body.item._id;
  assert.equal((await jar().req('GET', '/api/public/training')).body.total, 0, 'unverified institute hidden');
  r = await S.admin.req('GET', '/api/admin/institutes'); const iid = r.body.items[0]._id;
  await S.admin.req('PATCH', '/api/admin/institutes/' + iid + '/status', { status: 'verified' });
  await S.admin.req('PATCH', '/api/admin/training/' + S.train + '/status', { status: 'approved' });
  assert.equal((await jar().req('GET', '/api/public/training?fee=free')).body.total, 1);
  assert.equal((await S.student.req('POST', '/api/student/training/' + S.train + '/register')).status, 201);
  assert.equal((await S.student.req('POST', '/api/student/training/' + S.train + '/register')).status, 409);
  assert.equal((await S.student2.req('POST', '/api/student/training/' + S.train + '/register')).status, 400, 'seats full');
  r = await S.inst.req('GET', '/api/institute/registrations'); assert.equal(r.body.items.length, 1);
  assert.equal((await S.inst.req('PATCH', '/api/institute/registrations/' + r.body.items[0]._id, { status: 'confirmed' })).status, 200);
  assert.equal((await S.student.req('GET', '/api/student/registrations')).body.items[0].status, 'confirmed');
  assert.equal((await S.inst.req('GET', '/api/institute/stats')).body.stats.confirmedStudents, 1);
});

test('campus drive CRUD and public listing', async () => {
  let r = await S.ceo.req('POST', '/api/company/drives', { title: 'Campus 2026', collegeName: 'ABC College', driveDate: day(30) }); assert.equal(r.status, 201);
  await S.admin.req('PATCH', '/api/admin/drives/' + r.body.item._id + '/status', { status: 'approved' });
  assert.equal((await jar().req('GET', '/api/public/campus')).body.total, 1);
});

test('admin: stats, users, block, reports, categories, settings, roles, delete', async () => {
  let r = await S.admin.req('GET', '/api/admin/stats'); assert.ok(r.body.stats.users >= 7); assert.equal(r.body.stats.applications, 2);
  r = await S.admin.req('GET', '/api/admin/users?role=student'); assert.equal(r.body.items.length, 2);
  const s2 = r.body.items.find(u => u.email === 'stu2@t.com');
  assert.equal((await S.admin.req('PATCH', '/api/admin/users/' + s2._id + '/block', { blocked: true })).status, 200);
  assert.equal((await S.student2.req('GET', '/api/auth/me')).status, 403, 'blocked user locked out');
  assert.equal((await jar().req('POST', '/api/auth/login', { email: 'stu2@t.com', password: 'Passw0rd1' })).status, 403);
  await S.admin.req('PATCH', '/api/admin/users/' + s2._id + '/block', { blocked: false });
  assert.equal((await S.student2.req('GET', '/api/auth/me')).status, 200);
  r = await S.student.req('POST', '/api/reports', { type: 'job', target: S.job, reason: 'Looks like a fake posting' }); assert.equal(r.status, 201);
  await jar().req('POST', '/api/public/contact', { name: 'V', email: 'v@t.com', message: 'Hello admin' });
  r = await S.admin.req('GET', '/api/admin/reports'); assert.equal(r.body.items.length, 2);
  assert.equal((await S.admin.req('PATCH', '/api/admin/reports/' + r.body.items[0]._id, { status: 'resolved' })).status, 200);
  r = await S.admin.req('POST', '/api/admin/categories', { name: 'Hospitality', type: 'job' }); assert.equal(r.status, 201);
  assert.equal((await S.admin.req('POST', '/api/admin/categories', { name: 'Hospitality', type: 'job' })).status, 409);
  assert.equal((await jar().req('GET', '/api/public/categories')).body.items.length, 1);
  assert.equal((await S.admin.req('DELETE', '/api/admin/categories/' + r.body.item._id)).status, 200);
  r = await S.admin.req('PUT', '/api/admin/settings', { siteName: 'My Portal', autoApprovePostings: true }); assert.equal(r.body.settings.siteName, 'My Portal');
  assert.equal((await jar().req('GET', '/api/public/settings')).body.settings.siteName, 'My Portal');
  r = await S.ceo.req('POST', '/api/company/jobs', { title: 'Auto', description: 'd', location: 'M', deadline: day(4) }); assert.equal(r.body.item.approval, 'approved');
  await S.admin.req('PUT', '/api/admin/settings', { autoApprovePostings: false });
  assert.equal((await S.student.req('PATCH', '/api/admin/users/' + s2._id + '/role', { makeAdmin: true })).status, 403, 'only admin can grant admin');
  assert.equal((await S.admin.req('PATCH', '/api/admin/users/' + s2._id + '/role', { makeAdmin: true })).status, 200);
  assert.equal((await S.admin.req('PATCH', '/api/admin/users/' + s2._id + '/role', { makeAdmin: false })).status, 200);
  assert.equal((await S.admin.req('GET', '/api/admin/applications')).body.items.length, 1);
  assert.equal((await S.admin.req('GET', '/api/admin/nonsense')).status, 404);
  assert.equal((await S.admin.req('PATCH', '/api/admin/companies/' + S.company + '/block', { blocked: true })).status, 200);
  assert.equal((await jar().req('GET', '/api/public/jobs')).body.total, 0, 'blocked company hidden');
  assert.equal((await S.ceo.req('GET', '/api/company/jobs')).status, 403, 'blocked company cannot operate');
  await S.admin.req('PATCH', '/api/admin/companies/' + S.company + '/block', { blocked: false });
  assert.equal((await S.admin.req('DELETE', '/api/admin/jobs/' + S.job)).status, 200);
  assert.equal((await S.admin.req('DELETE', '/api/admin/users/' + s2._id)).status, 200);
});

test('profile update, change password, forgot/reset password', async () => {
  let r = await S.student.req('PUT', '/api/auth/me', { name: 'Stu Updated', skills: 'HTML, CSS', education: [{ degree: 'B.E.', institution: 'XYZ', year: 2025 }] });
  assert.deepEqual(r.body.user.skills, ['html', 'css']);
  assert.equal((await S.student.req('PUT', '/api/auth/password', { currentPassword: 'nope', newPassword: 'NewPass123' })).status, 400);
  assert.equal((await S.student.req('PUT', '/api/auth/password', { currentPassword: 'Passw0rd1', newPassword: 'NewPass123' })).status, 200);
  const j = jar();
  r = await j.req('POST', '/api/auth/forgot-password', { email: 'stu1@t.com' }); const token = new URL(r.body.devResetLink).searchParams.get('token');
  assert.equal((await j.req('POST', '/api/auth/reset-password', { token: 'bad', password: 'Another123' })).status, 400);
  assert.equal((await j.req('POST', '/api/auth/reset-password', { token, password: 'Another123' })).status, 200);
  assert.equal((await j.req('POST', '/api/auth/reset-password', { token, password: 'Another456' })).status, 400, 'token is single-use');
  assert.equal((await j.req('POST', '/api/auth/login', { email: 'stu1@t.com', password: 'Another123' })).status, 200);
  r = await j.req('POST', '/api/auth/forgot-password', { email: 'nobody@t.com' }); assert.equal(r.status, 200, 'does not reveal unknown emails');
});

test('frontend pages are served', async () => {
  for (const p of ['/', '/index.html', '/login.html', '/jobs.html', '/admin/index.html', '/company/index.html', '/student/index.html'])
    assert.equal((await fetch(base + p)).status, 200, p);
});
}
