const { createClient } = require('@supabase/supabase-js');

let client;

function getSupabase() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. Configure them in .env.');
  }
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  return client;
}

async function connectDB() {
  const { error } = await getSupabase().from('settings').select('key').limit(1);
  if (error) throw new Error('Supabase connection failed: ' + error.message);
  console.log('Connected to Supabase PostgreSQL.');
}

module.exports = { getSupabase, connectDB };
