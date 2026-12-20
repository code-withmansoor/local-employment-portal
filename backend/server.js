const path = require('path');
const env = require('./config/env');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { connectDB } = require('./config/db');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], scriptSrcAttr: ["'none'"], styleSrc: ["'self'", "'unsafe-inline'"],
  fontSrc: ["'self'", 'data:'], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"] } } }));
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests. Slow down.' } }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/public', require('./routes/public'));
app.use('/api/student', require('./routes/student'));
app.use('/api/company', require('./routes/company'));
app.use('/api/institute', require('./routes/institute'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/common'));
app.use('/api', notFound);

app.use('/uploads/logos', express.static(path.join(__dirname, 'uploads', 'logos')));   // resumes are NOT public
// Bootstrap 5 and Bootstrap Icons are installed by npm and served locally (works without internet / CDN)
app.use('/vendor/bootstrap', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap', 'dist')));
app.use('/vendor/icons', express.static(path.join(__dirname, '..', 'node_modules', 'bootstrap-icons', 'font')));
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use(errorHandler);

module.exports = app;

if (require.main === module) {
  connectDB().then(() => app.listen(env.port, () => console.log(`Server running at http://localhost:${env.port}`)))
    .catch(err => { console.error('\nCould not start the server:', err.message, '\nCheck SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env file and apply supabase/schema.sql.'); process.exit(1); });
}
