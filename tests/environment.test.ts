import { createRequire } from 'node:module';
import { expect, it } from 'vitest';
import { expoGoLocalUrl } from '../apps/mobile/src/lib/expo-go-local-url';
const { validateEnvironment } = createRequire(import.meta.url)('../config/validate-environment.cjs');
const registry = createRequire(import.meta.url)('../config/environments.json');
it('prevents local builds from reaching a cloud database', () => {
  expect(() => validateEnvironment('local', 'https://production.supabase.co')).toThrow();
  expect(validateEnvironment('local', 'http://127.0.0.1:54321').applicationId).toBe('com.saymyday.app.local');
});
it('configured development and production builds cannot swap project URLs', () => {
  const oldDev = registry.development.projectRef, oldProd = registry.production.projectRef;
  registry.development.projectRef = 'development-test'; registry.production.projectRef = 'production-test';
  try {
    expect(validateEnvironment('development', 'https://development-test.supabase.co').scheme).toBe('saymyday-dev');
    expect(validateEnvironment('production', 'https://production-test.supabase.co').scheme).toBe('saymyday');
    expect(() => validateEnvironment('development', 'https://production-test.supabase.co')).toThrow();
    expect(() => validateEnvironment('production', 'https://development-test.supabase.co')).toThrow();
  } finally { registry.development.projectRef = oldDev; registry.production.projectRef = oldProd; }
});
it('refuses unconfigured or implicit cloud environments', () => {
  expect(() => validateEnvironment('production', 'https://anything.supabase.co')).toThrow();
  expect(() => validateEnvironment('unknown', 'http://localhost')).toThrow();
});

it('connects an Expo Go phone to the local database through the Metro LAN host', () => {
  expect(expoGoLocalUrl('http://127.0.0.1:56321', '192.168.45.21:8082')).toBe('http://192.168.45.21:56321');
  expect(expoGoLocalUrl('http://localhost:56321', '10.1.2.3:8081')).toBe('http://10.1.2.3:56321');
  expect(expoGoLocalUrl('http://127.0.0.1:56321', 'project.exp.direct')).toBe('http://127.0.0.1:56321');
  expect(expoGoLocalUrl('http://127.0.0.1:56321', '192.168.example.com')).toBe('http://127.0.0.1:56321');
  expect(expoGoLocalUrl('http://192.168.1.5:56321', '192.168.45.21:8082')).toBe('http://192.168.1.5:56321');
});
