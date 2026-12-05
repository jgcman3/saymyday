import { expect, it, vi } from 'vitest';
const exchange = vi.hoisted(() => vi.fn());
vi.mock('../apps/mobile/src/lib/supabase', () => ({ supabase: { auth: { exchangeCodeForSession: exchange } } }));
import { completeOAuth } from '../apps/mobile/src/lib/oauth';
it('both native callback recipients finish even though the code is one-use', async () => {
  exchange.mockResolvedValueOnce({ error: null }).mockResolvedValue({ error: new Error('code already used') });
  await expect(Promise.all([completeOAuth('single-use-code'), completeOAuth('single-use-code')])).resolves.toEqual([undefined, undefined]);
});
