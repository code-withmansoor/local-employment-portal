const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const c = require('../controllers/publicController');
router.get('/jobs', c.jobs); router.get('/jobs/:id', c.job);
router.get('/internships', c.internships); router.get('/internships/:id', c.internship);
router.get('/training', c.training); router.get('/training/:id', c.trainingOne);
router.get('/campus', c.campus);
router.get('/companies', c.companies); router.get('/companies/:id', c.company);
router.get('/categories', c.categories); router.get('/stats', c.stats); router.get('/settings', c.settings);
router.post('/contact', [body('name').trim().notEmpty().withMessage('Name is required.'), body('email').isEmail().withMessage('Valid email is required.'),
  body('message').trim().isLength({ min: 5, max: 2000 }).withMessage('Message must be 5-2000 characters.'), validate], c.contact);
module.exports = router;
