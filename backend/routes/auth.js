const router = require('express').Router();
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const c = require('../controllers/authController');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again after 15 minutes.' } });

const pw = body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
  .matches(/[A-Za-z]/).withMessage('Password must contain a letter.').matches(/\d/).withMessage('Password must contain a number.');

router.post('/register', limiter, [
  body('name').trim().notEmpty().withMessage('Name is required.').isLength({ max: 100 }),
  body('email').isEmail().withMessage('Enter a valid email.').normalizeEmail(),
  pw,
  body('role').isIn(['student', 'ceo', 'institute']).withMessage('Invalid role.'),
  body('companyName').if(body('role').equals('ceo')).trim().notEmpty().withMessage('Company name is required.'),
  body('instituteName').if(body('role').equals('institute')).trim().notEmpty().withMessage('Institute name is required.'),
  validate], c.register);
router.post('/login', limiter, [body('email').isEmail().withMessage('Enter a valid email.').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required.'), validate], c.login);
router.post('/logout', c.logout);
router.post('/forgot-password', limiter, [body('email').isEmail().withMessage('Enter a valid email.').normalizeEmail(), validate], c.forgotPassword);
router.post('/reset-password', limiter, [body('token').notEmpty(), pw, validate], c.resetPassword);
router.get('/me', protect, c.me);
router.put('/me', protect, [body('name').optional().trim().notEmpty(), validate], c.updateMe);
router.put('/password', protect, [body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters.')
  .matches(/[A-Za-z]/).withMessage('New password must contain a letter.').matches(/\d/).withMessage('New password must contain a number.'), validate], c.changePassword);
module.exports = router;
