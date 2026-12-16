import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const env = JSON.parse(execFileSync('node_modules/.bin/supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
if (env.API_URL !== 'http://127.0.0.1:56321') throw new Error('Local database required');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const path = process.argv.includes('--signup') ? '.local/signup-test-account.json' : '.local/test-account.json';
const existing = existsSync(path) && !process.argv.includes('--new');
const account = existing ? JSON.parse(readFileSync(path, 'utf8')) : { email: `local-${randomUUID()}@test.invalid`, password: randomUUID() };
if (!existing) {
  const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
  const result = await admin.auth.admin.createUser({ ...account, email_confirm: true });
  if (result.error) throw result.error;
  mkdirSync('.local', { recursive: true });
  writeFileSync(path, JSON.stringify(account), { mode: 0o600 });
}
const client = createClient(env.API_URL, env.ANON_KEY, options);
const result = await client.auth.signInWithPassword(account);
if (result.error) throw new Error(`Local test account unavailable. Run this command with --new to replace ${path}.`);
await client.auth.signOut({ scope: 'local' });
console.log('Local test account ready. Restart Expo to show the local-only login button. Credentials were not printed.');
