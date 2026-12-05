import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync, copyFileSync } from 'node:fs';
const status = JSON.parse(execFileSync('node_modules/.bin/supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
if (status.API_URL !== 'http://127.0.0.1:56321') throw new Error('Unexpected local server');
const destination = 'apps/mobile/.env.local';
if (!existsSync(destination)) writeFileSync(destination, `APP_ENV=local\nEXPO_PUBLIC_SUPABASE_URL=${status.API_URL}\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY ?? status.ANON_KEY}\n`, { mode: 0o600 });
if (!existsSync('supabase/.env.local')) copyFileSync('supabase/.env.example', 'supabase/.env.local');
console.log('Local configuration ready. Existing files were preserved; no secret values printed.');
