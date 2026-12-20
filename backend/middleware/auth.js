const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const TABLE = require('../models');
const { client, unwrap, apiRow } = require('../services/db');
const asyncHandler = require('./asyncHandler');

// Reads the JWT from the httpOnly cookie (or an Authorization: Bearer header), loads the user.
exports.protect = asyncHandler(async (req, res, next) => {
  let token = req.cookies && req.cookies.token;
  const h = req.headers.authorization;
  if (!token && h && h.startsWith('Bearer ')) token = h.slice(7);
  if (!token) return res.status(401).json({ message: 'Please log in to continue.' });
  let payload;
  try { payload = jwt.verify(token, jwtSecret); }
  catch (e) { return res.status(401).json({ message: 'Your session has expired. Please log in again.' }); }
  const user = apiRow(unwrap(await client().from(TABLE.User).select('*').eq('id', payload.id).maybeSingle()));
  if (!user) return res.status(401).json({ message: 'Account no longer exists.' });
  if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked. Contact the administrator.' });
  req.user = user;
  next();
});

// Role-based access control
exports.authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'You do not have permission to access this resource.' });
  next();
};

// For CEO and HR: attaches the company the user belongs to. HR can never see another company's data.
exports.companyScope = asyncHandler(async (req, res, next) => {
  if (!req.user.company) return res.status(403).json({ message: 'No company is linked to your account.' });
  const company = apiRow(unwrap(await client().from(TABLE.Company).select('*').eq('id', req.user.company).maybeSingle()));
  if (!company) return res.status(404).json({ message: 'Company not found.' });
  if (company.isBlocked) return res.status(403).json({ message: 'This company has been blocked by the administrator.' });
  req.company = company;
  next();
});

exports.instituteScope = asyncHandler(async (req, res, next) => {
  const inst = req.user.institute && apiRow(unwrap(await client().from(TABLE.TrainingInstitute).select('*').eq('id', req.user.institute).maybeSingle()));
  if (!inst) return res.status(403).json({ message: 'No institute is linked to your account.' });
  req.institute = inst;
  next();
});

// HR permission flags (CEO always allowed)
exports.needPerm = (flag) => (req, res, next) => {
  if (req.user.role === 'ceo' || req.user.permissions[flag]) return next();
  res.status(403).json({ message: 'You do not have this permission. Ask your CEO to enable it.' });
};
