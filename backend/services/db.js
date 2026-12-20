const { getSupabase } = require('../config/db');

const client = () => getSupabase();

function unwrap(result) {
  if (result.error) {
    const error = new Error(result.error.message);
    error.code = result.error.code;
    error.details = result.error.details;
    error.constraint = result.error.constraint ||
      (result.error.message.match(/unique constraint ["']([^"']+)["']/i) || [])[1];
    error.status = result.error.code === '23505' ? 409 : result.error.code === '23503' ? 400 : 500;
    throw error;
  }
  return result.data;
}

function apiRow(row) {
  if (!row) return row;
  if (Array.isArray(row)) return row.map(apiRow);
  if (typeof row !== 'object' || row instanceof Date) return row;
  const { id, ...data } = row;
  const result = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, apiRow(value)]));
  if (id !== undefined) result._id = id;
  return result;
}

function apiRows(rows) {
  return (rows || []).map(apiRow);
}

async function one(table, id, select = '*') {
  return apiRow(unwrap(await client().from(table).select(select).eq('id', id).maybeSingle()));
}

async function insert(table, values) {
  return apiRow(unwrap(await client().from(table).insert(values).select('*').single()));
}

async function insertMany(table, values) {
  return apiRows(unwrap(await client().from(table).insert(values).select('*')));
}

async function update(table, id, values, filters = {}) {
  let query = client().from(table).update({ ...values, updatedAt: new Date().toISOString() }).eq('id', id);
  for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
  return apiRow(unwrap(await query.select('*').maybeSingle()));
}

async function remove(table, id, filters = {}) {
  let query = client().from(table).delete().eq('id', id);
  for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
  return apiRow(unwrap(await query.select('*').maybeSingle()));
}

async function count(table, filters = {}) {
  let query = client().from(table).select('id', { count: 'exact', head: true });
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) query = query.in(key, value);
    else query = query.eq(key, value);
  }
  const result = await query;
  if (result.error) unwrap(result);
  return result.count || 0;
}

module.exports = { client, unwrap, apiRow, apiRows, one, insert, insertMany, update, remove, count };
