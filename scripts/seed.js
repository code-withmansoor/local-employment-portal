// Optional sample data. Usage: npm run seed. Only accounts ending in @seed.example are replaced.
require('../backend/config/env');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { connectDB } = require('../backend/config/db');
const { client, unwrap, insert, insertMany, update } = require('../backend/services/db');
const T = require('../backend/models');

const day = n => new Date(Date.now() + n * 86400000).toISOString();
const password = process.env.SEED_PASSWORD || (crypto.randomBytes(5).toString('hex') + 'Aa1');
const run = async () => {
  unwrap(await client().from(T.User).delete().like('email', '%@seed.example'));
  const categories = [['Information Technology', 'job'], ['Manufacturing', 'job'], ['Healthcare', 'job'], ['Retail & Sales', 'job'],
    ['Education', 'job'], ['Electrical & Electronics', 'job'], ['Vocational', 'training'], ['Technical', 'training'],
    ['Information Technology', 'industry'], ['Manufacturing', 'industry'], ['Healthcare', 'industry']].map(([name, type]) => ({ name, type }));
  unwrap(await client().from(T.Category).upsert(categories, { onConflict: 'name,type', ignoreDuplicates: true }));

  const hashed = await bcrypt.hash(password, 12);
  const mkUser = options => insert(T.User, { password: hashed, ...options });
  const students = [];
  for (const [name, location, skills] of [['Asha Rao', 'Bengaluru', ['javascript', 'html', 'css']],
    ['Ravi Kumar', 'Mysuru', ['electrical wiring', 'plc']], ['Meena Iyer', 'Bengaluru', ['accounting', 'excel']]]) {
    students.push(await mkUser({ name, email: name.split(' ')[0].toLowerCase() + '@seed.example', role: 'student', location, skills, phone: '9000000000',
      education: [{ degree: 'B.E.', institution: 'Local Engineering College', year: 2025 }] }));
  }
  const companies = [];
  for (const [name, industry, location, email] of [['TechNova Solutions', 'Information Technology', 'Bengaluru', 'technova'],
    ['Sunrise Manufacturing', 'Manufacturing', 'Mysuru', 'sunrise'], ['CareWell Hospitals', 'Healthcare', 'Bengaluru', 'carewell']]) {
    const owner = await mkUser({ name: name + ' CEO', email: email + '.ceo@seed.example', role: 'ceo', location });
    const company = await insert(T.Company, { name, owner: owner._id, industry, location,
      description: name + ' is a leading local employer offering growth opportunities.', website: 'https://example.com',
      contactEmail: email + '@seed.example', contactPhone: '9111111111', verification: 'verified' });
    await update(T.User, owner._id, { company: company._id });
    companies.push(company);
  }
  await mkUser({ name: 'Priya HR', email: 'priya.hr@seed.example', role: 'hr', company: companies[0]._id });

  const approved = { approval: 'approved', status: 'active' };
  await insertMany(T.Job, [
    { title: 'Junior Web Developer', company: companies[0]._id, description: 'Build and maintain responsive websites using HTML, CSS and JavaScript.', category: 'Information Technology', skills: ['html', 'css', 'javascript'], qualification: 'B.E./B.Tech', experience: 0, jobType: 'full-time', salaryMin: 20000, salaryMax: 30000, vacancies: 3, location: 'Bengaluru', deadline: day(30), contactDetails: 'hr@technova.example', ...approved, featured: true },
    { title: 'Node.js Backend Intern-to-Hire', company: companies[0]._id, description: 'Work on REST APIs with Node.js and PostgreSQL.', category: 'Information Technology', skills: ['node.js', 'postgresql'], qualification: 'B.E./B.Tech', experience: 1, jobType: 'full-time', salaryMin: 30000, salaryMax: 45000, vacancies: 2, location: 'Bengaluru', deadline: day(25), ...approved, featured: true },
    { title: 'Electrical Technician', company: companies[1]._id, description: 'Maintain plant electrical systems and PLC panels.', category: 'Electrical & Electronics', skills: ['electrical wiring', 'plc'], qualification: 'Diploma', experience: 2, jobType: 'full-time', salaryMin: 18000, salaryMax: 26000, vacancies: 4, location: 'Mysuru', deadline: day(20), ...approved, featured: true },
    { title: 'Production Supervisor', company: companies[1]._id, description: 'Supervise the assembly line and quality checks.', category: 'Manufacturing', skills: ['supervision', 'quality'], qualification: 'Any Graduate', experience: 3, jobType: 'full-time', salaryMin: 28000, salaryMax: 38000, vacancies: 1, location: 'Mysuru', deadline: day(15), ...approved },
    { title: 'Medical Records Assistant', company: companies[2]._id, description: 'Manage patient records and data entry.', category: 'Healthcare', skills: ['excel', 'data entry'], qualification: '12th Pass', experience: 0, jobType: 'part-time', salaryMin: 12000, salaryMax: 16000, vacancies: 5, location: 'Bengaluru', deadline: day(18), ...approved },
    { title: 'Accounts Executive', company: companies[2]._id, description: 'Handle billing, invoices and basic accounting.', category: 'Retail & Sales', skills: ['accounting', 'excel', 'tally'], qualification: 'B.Com', experience: 1, jobType: 'full-time', salaryMin: 20000, salaryMax: 28000, vacancies: 2, location: 'Bengaluru', deadline: day(28), ...approved }
  ]);
  await insertMany(T.Internship, [
    { title: 'Frontend Development Intern', company: companies[0]._id, description: 'Learn modern UI development with mentors.', skills: ['html', 'css', 'javascript'], durationMonths: 3, stipend: 8000, eligibility: 'Final-year engineering students', positions: 5, location: 'Bengaluru', deadline: day(20), ...approved },
    { title: 'Industrial Automation Intern', company: companies[1]._id, description: 'Hands-on exposure to PLC and SCADA systems.', skills: ['plc', 'scada'], durationMonths: 6, stipend: 6000, eligibility: 'Diploma/EEE students', positions: 3, location: 'Mysuru', deadline: day(22), ...approved }
  ]);
  await insertMany(T.CampusDrive, [{ title: 'TechNova Campus Hiring 2026', company: companies[0]._id, collegeName: 'Local Engineering College',
    description: 'Hiring fresh graduates for software roles.', eligibility: 'CGPA 6.5+', positions: 'Software Engineer Trainee', package: '4 - 6 LPA',
    driveDate: day(40), venue: 'College Auditorium', location: 'Bengaluru', ...approved }]);

  const owner = await mkUser({ name: 'SkillBridge Admin', email: 'skillbridge@seed.example', role: 'institute', location: 'Bengaluru' });
  const institute = await insert(T.TrainingInstitute, { name: 'SkillBridge Training Institute', owner: owner._id, location: 'Bengaluru',
    description: 'Industry-focused vocational training.', verification: 'verified', contactEmail: 'info@skillbridge.example' });
  await update(T.User, owner._id, { institute: institute._id });
  await insertMany(T.TrainingProgram, [
    { title: 'Full-Stack Web Development Bootcamp', providerType: 'institute', institute: institute._id, description: 'HTML, CSS, JavaScript, Node.js and PostgreSQL from scratch.', programType: 'technical', skills: ['javascript', 'node.js'], eligibility: 'Any graduate', durationWeeks: 12, fee: 15000, seats: 30, location: 'Bengaluru', registrationDeadline: day(21), startDate: day(30), ...approved },
    { title: 'Basic Computer & Digital Skills (Free)', providerType: 'institute', institute: institute._id, description: 'Free community course on computers, internet and office tools.', programType: 'skill-development', eligibility: '10th pass', durationWeeks: 4, fee: 0, seats: 50, location: 'Bengaluru', registrationDeadline: day(14), ...approved },
    { title: 'Industrial Wiring & PLC Certificate', providerType: 'company', company: companies[1]._id, description: 'Vocational training in industrial electrical work.', programType: 'vocational', skills: ['electrical wiring', 'plc'], eligibility: 'ITI / Diploma', durationWeeks: 8, fee: 0, seats: 20, location: 'Mysuru', registrationDeadline: day(18), ...approved }
  ]);
  console.log('\nSample data created.\nAll sample accounts use the password:', password, '\n(Change SEED_PASSWORD in .env to choose your own.)');
  console.log('Student:   asha@seed.example\nCEO:       technova.ceo@seed.example\nHR:        priya.hr@seed.example (company: TechNova)\nInstitute: skillbridge@seed.example');
  console.log('Admin accounts are NOT created by the seed. Run: npm run create-admin');
};

connectDB().then(run).catch(error => { console.error('Seed failed:', error.message); process.exitCode = 1; });
