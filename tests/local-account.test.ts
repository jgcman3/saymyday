import { createRequire } from 'node:module';
import { expect, it, vi } from 'vitest';
import appConfig from '../apps/mobile/app.config';
const registry = createRequire(import.meta.url)('../config/environments.json');
it('never includes local account credentials in development or production config', () => {
  const previous = structuredClone(registry);
  registry.development.projectRef = 'dev-test';
  registry.production.projectRef = 'prod-test';
  try {
    for (const environment of ['development', 'production']) {
      vi.stubEnv('APP_ENV', environment);
      vi.stubEnv('EXPO_PUBLIC_SUPABASE_URL', `https://${registry[environment].projectRef}.supabase.co`);
      const extra = appConfig().extra;
      expect(extra).not.toHaveProperty('localTestAccount');
      expect(extra).not.toHaveProperty('localSignupTestAccount');
    }
  } finally {
    Object.assign(registry, previous);
    vi.unstubAllEnvs();
  }
});
