// Creates or promotes an administrator. Usage: npm run create-admin.
require('../backend/config/env');
const readline = require('readline');
const bcrypt = require('bcryptjs');
const { connectDB } = require('../backend/config/db');
const { client, unwrap, apiRow, insert, update } = require('../backend/services/db');
const TABLE = require('../backend/models');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muted = false;
rl._writeToOutput = text => { if (!muted) rl.output.write(text); else if (text.includes('\n') || text.includes('\r')) rl.output.write('\n'); };
const ask = (question, hide) => new Promise(resolve => {
  rl.question(question, answer => { muted = false; resolve(answer.trim()); });
  muted = !!hide;
});

(async () => {
  await connectDB();
  const name = process.env.ADMIN_NAME || await ask('Admin name: ');
  const email = (process.env.ADMIN_EMAIL || await ask('Admin email: ')).toLowerCase();
  const password = process.env.ADMIN_PASSWORD || await ask('Admin password (min 8 chars, letters + numbers; hidden): ', true);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Invalid email.');
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    throw new Error('Password must be at least 8 characters with letters and numbers.');
  const existing = apiRow(unwrap(await client().from(TABLE.User).select('id,name').eq('email', email).maybeSingle()));
  const values = { name: name || (existing && existing.name), email, password: await bcrypt.hash(password, 12),
    role: 'admin', company: null, institute: null };
  if (existing) await update(TABLE.User, existing._id, values);
  else await insert(TABLE.User, values);
  console.log('\nAdministrator ready. Log in at http://localhost:' + (process.env.PORT || 5000) + '/login.html with', email);
})().catch(error => { console.error('Failed:', error.message); process.exitCode = 1; })
  .finally(() => rl.close());
