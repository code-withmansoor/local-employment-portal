const asyncHandler = require('../middleware/asyncHandler');
const { client, unwrap, apiRow, apiRows, insert, update, remove } = require('../services/db');
const { pick, toArray, getSettings } = require('../services/helpers');

module.exports = function crud(table, { scope, fields, arrays = [], extraCreate = () => ({}) }) {
  const clean = (body) => {
    const data = pick(body, fields);
    arrays.forEach(key => { if (body[key] !== undefined) data[key] = toArray(body[key]); });
    return data;
  };
  const filters = (req) => scope(req);
  return {
    list: asyncHandler(async (req, res) => {
      const owner = filters(req);
      let query = client().from(table).select('*').order('createdAt', { ascending: false });
      for (const [key, value] of Object.entries(owner)) query = query.eq(key, value);
      res.json({ items: apiRows(unwrap(await query)) });
    }),
    create: asyncHandler(async (req, res) => {
      const settings = await getSettings();
      const item = await insert(table, { ...clean(req.body), ...filters(req), postedBy: req.user._id, ...extraCreate(req),
        approval: settings.autoApprovePostings ? 'approved' : 'pending' });
      res.status(201).json({ item, message: settings.autoApprovePostings ? 'Published.' : 'Saved. It will be visible publicly after admin approval and company verification.' });
    }),
    update: asyncHandler(async (req, res) => {
      const existing = apiRow(unwrap(await client().from(table).select('id,approval').eq('id', req.params.id)
        .match(filters(req)).maybeSingle()));
      if (!existing) return res.status(404).json({ message: 'Not found.' });
      const data = clean(req.body);
      if (existing.approval === 'rejected') data.approval = 'pending';
      const item = await update(table, req.params.id, data, filters(req));
      res.json({ item, message: 'Updated.' });
    }),
    remove: asyncHandler(async (req, res) => {
      const item = await remove(table, req.params.id, filters(req));
      if (!item) return res.status(404).json({ message: 'Not found.' });
      res.json({ message: 'Deleted.' });
    })
  };
};
