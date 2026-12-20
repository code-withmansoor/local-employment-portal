const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const asyncHandler = require('../middleware/asyncHandler');
const { protect } = require('../middleware/auth');
const TABLE = require('../models');
const { client, unwrap, apiRow, apiRows, insert } = require('../services/db');

router.use(protect);

// ---- notifications (all roles) ----
router.get('/notifications', asyncHandler(async (req, res) => {
  const items = apiRows(unwrap(await client().from(TABLE.Notification).select('*').eq('user', req.user._id).order('createdAt', { ascending: false }).limit(100)));
  res.json({ items, unread: items.filter(n => !n.read).length });
}));
router.patch('/notifications/read-all', asyncHandler(async (req, res) => {
  unwrap(await client().from(TABLE.Notification).update({ read: true, updatedAt: new Date().toISOString() }).eq('user', req.user._id).eq('read', false));
  res.json({ message: 'All marked as read.' });
}));
router.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  unwrap(await client().from(TABLE.Notification).update({ read: true, updatedAt: new Date().toISOString() }).eq('id', req.params.id).eq('user', req.user._id));
  res.json({ message: 'Marked as read.' });
}));

// ---- report a fake job / company / user ----
router.post('/reports', [body('type').isIn(['job', 'company', 'user', 'internship', 'training']).withMessage('Invalid report type.'),
  body('reason').trim().isLength({ min: 5, max: 2000 }).withMessage('Please describe the problem (5-2000 characters).'), validate],
  asyncHandler(async (req, res) => {
    await insert(TABLE.Report, { type: req.body.type, target: req.body.target || null, reporter: req.user._id, reason: req.body.reason, subject: req.body.subject });
    res.status(201).json({ message: 'Report submitted. Thank you.' });
  }));

// ---- secure resume download: owner, admin, or the company that received an application from this user ----
router.get('/files/resume/:userId', asyncHandler(async (req, res) => {
  const owner = apiRow(unwrap(await client().from(TABLE.User).select('id,resume').eq('id', req.params.userId).maybeSingle()));
  if (!owner || !owner.resume || !owner.resume.path) return res.status(404).json({ message: 'Resume not found.' });
  let allowed = String(req.user._id) === String(owner._id) || req.user.role === 'admin';
  if (!allowed && ['ceo', 'hr'].includes(req.user.role) && req.user.company) {
    if (req.user.role === 'hr' && !req.user.permissions.canManageApplicants) allowed = false;
    else {
      const jobApp = unwrap(await client().from(TABLE.JobApplication).select('id').eq('applicant', owner._id).eq('company', req.user.company).limit(1));
      const internApp = unwrap(await client().from(TABLE.InternshipApplication).select('id').eq('applicant', owner._id).eq('company', req.user.company).limit(1));
      allowed = !!(jobApp.length || internApp.length);
    }
  }
  if (!allowed) return res.status(403).json({ message: 'You are not allowed to view this resume.' });
  const file = path.join(__dirname, '..', 'uploads', 'resumes', path.basename(owner.resume.path));
  if (!fs.existsSync(file)) return res.status(404).json({ message: 'File missing on server.' });
  res.download(file, owner.resume.originalName || 'resume' + path.extname(file));
}));
module.exports = router;
