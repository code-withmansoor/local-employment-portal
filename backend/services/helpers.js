const { client, unwrap, apiRows, insert } = require('./db');
const TABLE = require('../models');

exports.escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
exports.toArray = (v) => Array.isArray(v) ? v.map(s => String(s).trim().toLowerCase()).filter(Boolean)
  : String(v || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
exports.pick = (obj, keys) => keys.reduce((o, k) => { if (obj[k] !== undefined) o[k] = obj[k]; return o; }, {});

exports.notify = async (user, title, message, type = 'info') => {
  try { return await insert(TABLE.Notification, { user, title, message, type }); }
  catch (e) { console.error('notify failed', e.message); return null; }
};

const DEFAULTS = { siteName: 'Local Skill & Employment Portal', tagline: 'Find local jobs, internships and skill training in one place.',
  contactEmail: 'support@example.com', contactPhone: '', address: '', autoApprovePostings: false };
exports.getSettings = async () => {
  const rows = unwrap(await client().from(TABLE.Setting).select('key,value'));
  const settings = { ...DEFAULTS };
  rows.forEach(row => { settings[row.key] = row.value; });
  return settings;
};

exports.visibleCompanyIds = async () =>
  unwrap(await client().from(TABLE.Company).select('id').eq('verification', 'verified').eq('isBlocked', false)).map(c => c.id);

exports.paginate = (q) => {
  const page = Math.max(parseInt(q.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 9, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
};

exports.apiRows = apiRows;
