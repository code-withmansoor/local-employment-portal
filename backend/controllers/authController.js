const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const asyncHandler = require('../middleware/asyncHandler');
const { client, unwrap, apiRow, insert, update, remove } = require('../services/db');
const { jwtSecret, jwtExpires, isProd } = require('../config/env');
const TABLE = require('../models');
const { toArray, pick, notify } = require('../services/helpers');

const publicUser = (user) => {
  if (!user) return user;
  const { password, resetTokenHash, resetTokenExpires, ...safe } = user;
  return safe;
};

const sendToken = (res, user, status = 200) => {
  const token = jwt.sign({ id: user._id }, jwtSecret, { expiresIn: jwtExpires });
  res.cookie('token', token, { httpOnly: true, sameSite: 'strict', secure: isProd, maxAge: 7 * 24 * 3600 * 1000 });
  res.status(status).json({ user: publicUser(user) });
};

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, role, phone, location, companyName, instituteName } = req.body;
  let user = await insert(TABLE.User, { name, email: email.toLowerCase(), password: await bcrypt.hash(password, 12), role, phone, location });
  try {
    if (role === 'ceo') {
      const company = await insert(TABLE.Company, { name: companyName, owner: user._id, location, contactEmail: email, contactPhone: phone });
      user = await update(TABLE.User, user._id, { company: company._id });
    } else if (role === 'institute') {
      const institute = await insert(TABLE.TrainingInstitute, { name: instituteName, owner: user._id, location, contactEmail: email, contactPhone: phone });
      user = await update(TABLE.User, user._id, { institute: institute._id });
    }
  } catch (error) {
    await remove(TABLE.User, user._id);
    throw error;
  }
  if (role === 'ceo' || role === 'institute') {
    const admins = unwrap(await client().from(TABLE.User).select('id').eq('role', 'admin'));
    if (admins.length) {
      await Promise.all(admins.map(admin => notify(admin.id, 'New verification request',
        (companyName || instituteName) + ' has registered and is waiting for verification.', 'verification')));
    }
  }
  sendToken(res, user, 201);
});

exports.login = asyncHandler(async (req, res) => {
  const row = unwrap(await client().from(TABLE.User).select('*').eq('email', req.body.email.toLowerCase()).maybeSingle());
  if (!row || !(await bcrypt.compare(req.body.password, row.password)))
    return res.status(401).json({ message: 'Invalid email or password.' });
  const user = apiRow(row);
  if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked. Contact the administrator.' });
  sendToken(res, user);
});

exports.logout = (req, res) => {
  res.clearCookie('token', { httpOnly: true, sameSite: 'strict', secure: isProd });
  res.json({ message: 'Logged out.' });
};

exports.me = asyncHandler(async (req, res) => {
  const user = { ...req.user };
  if (user.company) user.company = apiRow(unwrap(await client().from(TABLE.Company).select('id,name,logo,verification').eq('id', user.company).maybeSingle()));
  if (user.institute) user.institute = apiRow(unwrap(await client().from(TABLE.TrainingInstitute).select('id,name,logo,verification').eq('id', user.institute).maybeSingle()));
  res.json({ user: publicUser(user) });
});

exports.updateMe = asyncHandler(async (req, res) => {
  const data = pick(req.body, ['name', 'phone', 'location', 'bio', 'education']);
  if (req.body.skills !== undefined) data.skills = toArray(req.body.skills);
  if (Array.isArray(data.education)) data.education = data.education.filter(e => e && (e.degree || e.institution));
  const user = await update(TABLE.User, req.user._id, data);
  res.json({ user: publicUser(user), message: 'Profile updated.' });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const row = unwrap(await client().from(TABLE.User).select('password').eq('id', req.user._id).single());
  if (!(await bcrypt.compare(req.body.currentPassword, row.password))) return res.status(400).json({ message: 'Current password is incorrect.' });
  await update(TABLE.User, req.user._id, { password: await bcrypt.hash(req.body.newPassword, 12), mustChangePassword: false });
  res.json({ message: 'Password changed successfully.' });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  const user = apiRow(unwrap(await client().from(TABLE.User).select('id,email').eq('email', req.body.email.toLowerCase()).maybeSingle()));
  const out = { message: 'If this email is registered, a password reset link has been generated.' };
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await update(TABLE.User, user._id, { resetTokenHash, resetTokenExpires: new Date(Date.now() + 30 * 60 * 1000).toISOString() });
    const link = `${req.protocol}://${req.get('host')}/reset-password.html?token=${token}`;
    console.log('PASSWORD RESET LINK for', user.email, '->', link);
    if (!isProd) out.devResetLink = link;
  }
  res.json(out);
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const hash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const user = apiRow(unwrap(await client().from(TABLE.User).select('id').eq('resetTokenHash', hash)
    .gt('resetTokenExpires', new Date().toISOString()).maybeSingle()));
  if (!user) return res.status(400).json({ message: 'Reset link is invalid or has expired.' });
  await update(TABLE.User, user._id, { password: await bcrypt.hash(req.body.password, 12), resetTokenHash: null, resetTokenExpires: null });
  res.json({ message: 'Password reset successful. You can now log in.' });
});
