const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize, companyScope, needPerm } = require('../middleware/auth');
const upload = require('../middleware/upload');
const c = require('../controllers/companyController');

router.use(protect, authorize('ceo', 'hr'), companyScope);
const ceoOnly = authorize('ceo');
const post = needPerm('canPostJobs'), apps = needPerm('canManageApplicants');

const jobRules = [body('title').trim().notEmpty().withMessage('Title is required.'), body('description').trim().notEmpty().withMessage('Description is required.'),
  body('location').trim().notEmpty().withMessage('Location is required.'), body('deadline').isISO8601().withMessage('A valid deadline date is required.'), validate];
const mount = (name, h, rules = []) => {
  router.get('/' + name, h.list);
  router.post('/' + name, post, rules, h.create);
  router.put('/' + name + '/:id', post, h.update);
  router.delete('/' + name + '/:id', post, h.remove);
};
mount('jobs', c.jobs, jobRules);
mount('internships', c.internships, [...jobRules.slice(0, 3), body('durationMonths').isInt({ min: 1 }).withMessage('Duration (months) is required.'), jobRules[3], validate]);
mount('drives', c.drives, [body('title').trim().notEmpty().withMessage('Title is required.'), body('collegeName').trim().notEmpty().withMessage('College name is required.'),
  body('driveDate').isISO8601().withMessage('A valid drive date is required.'), validate]);
mount('training', c.training, [body('title').trim().notEmpty().withMessage('Title is required.'), body('description').trim().notEmpty().withMessage('Description is required.'),
  body('durationWeeks').isInt({ min: 1 }).withMessage('Duration (weeks) is required.'), body('registrationDeadline').isISO8601().withMessage('Registration deadline is required.'), validate]);

router.get('/profile', c.getCompany);
router.put('/profile', ceoOnly, [body('name').optional().trim().notEmpty(), validate], c.updateCompany);
router.post('/logo', ceoOnly, (req, res, next) => upload.logo(req, res, (e) => e ? next(e) : next()), c.uploadLogo);
router.get('/stats', c.stats);

router.get('/applications', apps, c.applications);
router.get('/applications/:type/:id', apps, c.application);
router.patch('/applications/:type/:id', apps, [body('status').isIn(['applied', 'shortlisted', 'interview', 'selected', 'rejected']).withMessage('Invalid status.'), validate], c.setStatus);
router.get('/interviews', apps, c.interviews);
router.post('/interviews', apps, [body('scheduledAt').isISO8601().withMessage('Interview date/time is required.'), body('application').notEmpty(), validate], c.scheduleInterview);
router.post('/notify', apps, [body('userId').notEmpty(), body('message').trim().notEmpty().withMessage('Message is required.'), validate], c.notifyCandidate);
router.get('/training-registrations', c.trainingRegistrations);
router.patch('/training-registrations/:id', post, [body('status').isIn(['registered', 'confirmed', 'rejected', 'completed']), validate], c.setRegistrationStatus);

router.get('/hr', ceoOnly, c.listHr);
router.post('/hr', ceoOnly, [body('name').trim().notEmpty().withMessage('Name is required.'), body('email').isEmail().withMessage('Valid email is required.').normalizeEmail(), validate], c.inviteHr);
router.put('/hr/:id', ceoOnly, c.updateHr);
router.delete('/hr/:id', ceoOnly, c.removeHr);
module.exports = router;
