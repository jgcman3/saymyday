import { createHash } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { signInWithApple } from '../apps/mobile/src/lib/apple-login';

const { prompt, exchange, nonce } = vi.hoisted(() => ({
  prompt: vi.fn(), exchange: vi.fn(), nonce: vi.fn(),
}));
vi.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { EMAIL: 'email' }, signInAsync: prompt,
}));
vi.mock('expo-crypto', () => ({
  randomUUID: nonce,
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: async (algorithm: string, input: string) => createHash(algorithm).update(input).digest('hex'),
}));
vi.mock('../apps/mobile/src/lib/supabase', () => ({
  supabase: { auth: { signInWithIdToken: exchange } },
}));

beforeEach(() => {
  vi.resetAllMocks();
  nonce.mockReturnValueOnce('request-1').mockReturnValueOnce('request-2');
  prompt.mockResolvedValue({ identityToken: 'signed-token', email: null });
  exchange.mockResolvedValue({ error: null });
});

it('uses a fresh hashed Apple nonce and exchanges the ID token with the original nonce, even on returning sign-in', async () => {
  for (const raw of ['request-1', 'request-2']) {
    await signInWithApple();
    expect(prompt).toHaveBeenLastCalledWith({
      requestedScopes: ['email'], nonce: createHash('sha256').update(raw).digest('hex'),
    });
    expect(exchange).toHaveBeenLastCalledWith({ provider: 'apple', token: 'signed-token', nonce: raw });
  }
});

it('treats the Apple sheet being dismissed as cancellation', async () => {
  prompt.mockRejectedValue(Object.assign(new Error('cancel'), { code: 'ERR_REQUEST_CANCELED' }));
  await expect(signInWithApple()).resolves.toBeUndefined();
  expect(exchange).not.toHaveBeenCalled();
});

it('does not start a session after a failed or incomplete Apple response', async () => {
  prompt.mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce({ identityToken: null });
  await expect(signInWithApple()).rejects.toThrow('failed');
  await expect(signInWithApple()).rejects.toThrow('missing_apple_identity_token');
  expect(exchange).not.toHaveBeenCalled();
});

it('forwards Supabase authentication errors to the login screen', async () => {
  exchange.mockResolvedValue({ error: new Error('invalid token') });
  await expect(signInWithApple()).rejects.toThrow('invalid token');
});
