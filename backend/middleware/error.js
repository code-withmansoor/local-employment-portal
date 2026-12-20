const { isProd } = require('../config/env');
const duplicateMessages = {
  users_email_lower_uq: 'Email already registered.',
  users_phone_digits_uq: 'Phone number already registered.',
  companies_owner_key: 'Company already registered.',
  training_institutes_owner_key: 'Training institute already registered.',
  job_applications_job_applicant_key: 'Application already submitted.',
  internship_applications_internship_applicant_key: 'Application already submitted.'
};

exports.notFound = (req, res) => res.status(404).json({ message: 'Route not found: ' + req.originalUrl });
exports.errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  let status = err.status || 500, message = err.message || 'Server error';
  if (err.code === '23505') {
    status = 409;
    message = duplicateMessages[err.constraint] || 'This record already exists.';
  }
  else if (err.code === '23503' || err.code === '22P02' || err.code === '23514') { status = 400; message = 'Invalid value or related record.'; }
  else if (err.name === 'MulterError') { status = 400; message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large.' : err.message; }
  if (status >= 500) { console.error(err); if (isProd) message = 'Something went wrong on the server.'; }
  res.status(status).json({ message });
};
