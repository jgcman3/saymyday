import { createRequire } from 'node:module';
import { expect, it } from 'vitest';
const { validateEnvironment } = createRequire(import.meta.url)('../config/validate-environment.cjs');
const registry = createRequire(import.meta.url)('../config/environments.json');
it('prevents local builds from reaching a cloud database', () => {
  expect(() => validateEnvironment('local', 'https://production.supabase.co')).toThrow();
  expect(validateEnvironment('local', 'http://127.0.0.1:54321').applicationId).toBe('com.sayyourway.app.local');
});
it('configured development and production builds cannot swap project URLs', () => {
  const oldDev = registry.development.projectRef, oldProd = registry.production.projectRef;
  registry.development.projectRef = 'development-test'; registry.production.projectRef = 'production-test';
  try {
    expect(validateEnvironment('development', 'https://development-test.supabase.co').scheme).toBe('sayyourway-dev');
    expect(validateEnvironment('production', 'https://production-test.supabase.co').scheme).toBe('sayyourway');
    expect(() => validateEnvironment('development', 'https://production-test.supabase.co')).toThrow();
    expect(() => validateEnvironment('production', 'https://development-test.supabase.co')).toThrow();
  } finally { registry.development.projectRef = oldDev; registry.production.projectRef = oldProd; }
});
it('refuses unconfigured or implicit cloud environments', () => {
  expect(() => validateEnvironment('production', 'https://anything.supabase.co')).toThrow();
  expect(() => validateEnvironment('unknown', 'http://localhost')).toThrow();
});
