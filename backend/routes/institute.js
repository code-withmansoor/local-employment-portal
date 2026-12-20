const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize, instituteScope } = require('../middleware/auth');
const upload = require('../middleware/upload');
const c = require('../controllers/instituteController');
router.use(protect, authorize('institute'), instituteScope);
router.get('/profile', c.getProfile);
router.put('/profile', [body('name').optional().trim().notEmpty(), validate], c.updateProfile);
router.post('/logo', (req, res, next) => upload.logo(req, res, (e) => e ? next(e) : next()), c.uploadLogo);
router.get('/stats', c.stats);
router.get('/training', c.training.list);
router.post('/training', [body('title').trim().notEmpty().withMessage('Title is required.'), body('description').trim().notEmpty().withMessage('Description is required.'),
  body('durationWeeks').isInt({ min: 1 }).withMessage('Duration (weeks) is required.'), body('registrationDeadline').isISO8601().withMessage('Registration deadline is required.'), validate], c.training.create);
router.put('/training/:id', c.training.update);
router.delete('/training/:id', c.training.remove);
router.get('/registrations', c.registrations);
router.patch('/registrations/:id', [body('status').isIn(['registered', 'confirmed', 'rejected', 'completed']).withMessage('Invalid status.'), validate], c.setRegistrationStatus);
module.exports = router;
