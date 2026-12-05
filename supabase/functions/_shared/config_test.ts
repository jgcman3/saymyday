import { serverConfig } from './config.ts';
Deno.test('a local fixture cannot run against a cloud URL', () => {
  const values = { APP_ENV: 'local', SUPABASE_URL: 'https://production.supabase.co', AI_PROVIDER: 'fixture' };
  const old = Object.fromEntries(Object.keys(values).map(key => [key, Deno.env.get(key)]));
  try {
    for (const [key, value] of Object.entries(values)) Deno.env.set(key, value);
    let blocked = false;
    try { serverConfig(); } catch (error) { blocked = error instanceof Error && error.message === 'environment_mismatch'; }
    if (!blocked) throw new Error('Expected cloud/local environment mismatch');
  } finally {
    for (const [key, value] of Object.entries(old)) value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
  }
});
