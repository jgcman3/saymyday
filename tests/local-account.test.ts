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
      vi.stubEnv('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
      const extra = appConfig().extra;
      expect(extra).not.toHaveProperty('localTestAccount');
      expect(extra).not.toHaveProperty('localSignupTestAccount');
    }
  } finally {
    Object.assign(registry, previous);
    vi.unstubAllEnvs();
  }
});

it('blocks missing or private production keys and TestFlight sharing in the public app', () => {
  const original = registry.production.projectRef;
  registry.production.projectRef = 'prod-test';
  try {
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('EXPO_PUBLIC_SUPABASE_URL', 'https://prod-test.supabase.co');
    for (const key of ['', 'sb_secret_test']) {
      vi.stubEnv('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', key);
      expect(() => appConfig()).toThrow(/publishable key/);
    }
    vi.stubEnv('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubEnv('EXPO_PUBLIC_IOS_INSTALL_URL', 'https://testflight.apple.com/join/abc');
    expect(() => appConfig()).toThrow(/App Store URL/);
    vi.stubEnv('EXPO_PUBLIC_IOS_INSTALL_URL', 'https://apps.apple.com/app/id123456');
    expect(appConfig().ios?.bundleIdentifier).toBe('com.saymyday.app');
  } finally {
    registry.production.projectRef = original;
    vi.unstubAllEnvs();
  }
});
