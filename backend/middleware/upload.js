const multer = require('multer');
const path = require('path');
const crypto = require('crypto');

const mk = (dir, exts, mimes, maxMB) => multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '..', 'uploads', dir),
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: maxMB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!exts.includes(ext) || !mimes.includes(file.mimetype)) {
      const e = new Error('Invalid file type. Allowed: ' + exts.join(', ')); e.status = 400; return cb(e);
    }
    cb(null, true);
  }
});

exports.resume = mk('resumes', ['.pdf', '.doc', '.docx'],
  ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], 2).single('resume');
exports.logo = mk('logos', ['.png', '.jpg', '.jpeg', '.webp'], ['image/png', 'image/jpeg', 'image/webp'], 1).single('logo');
