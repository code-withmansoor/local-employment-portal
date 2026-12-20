require('dotenv').config();
const isProd = process.env.NODE_ENV === 'production';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'replace_with_a_secure_secret') {
  if (isProd) { console.error('Set a strong JWT_SECRET in .env'); process.exit(1); }
  console.warn('WARNING: JWT_SECRET is not set to a secure value. Change it in .env before real use.');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev_only_insecure_secret';
}
module.exports = {
  isProd,
  port: process.env.PORT || 5000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpires: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || (!isProd ? 'http://localhost:' + (process.env.PORT || 5000) : false),
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY
};
