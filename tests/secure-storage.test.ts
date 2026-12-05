import { expect, it } from 'vitest';
import { createSecureStorage } from '../apps/mobile/src/lib/secure-storage';
it('round-trips a large session and removes all chunks on signout', async () => {
  const map = new Map<string, string>();
  const storage = createSecureStorage({ getItem: async key => map.get(key) ?? null, setItem: async (key, value) => { expect(new TextEncoder().encode(value).length).toBeLessThan(2048); map.set(key, value); }, removeItem: async key => { map.delete(key); } });
  const value = JSON.stringify({ token: 'a'.repeat(6000), name: '이름'.repeat(600) });
  await storage.setItem('auth', value);
  expect(await storage.getItem('auth')).toBe(value);
  await storage.setItem('auth', 'replacement');
  expect(await storage.getItem('auth')).toBe('replacement');
  await storage.removeItem('auth');
  expect(map.size).toBe(0);
});
