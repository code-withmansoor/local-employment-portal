const { validationResult } = require('express-validator');
module.exports = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  const list = errors.array().map(e => e.msg);
  res.status(400).json({ message: list[0], errors: list });
};
