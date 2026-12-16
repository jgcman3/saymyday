import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'npm:jose@6.2.19';
import type { appleSignInConfig } from './config.ts';

const issuer = 'https://appleid.apple.com';
const appleKeys = createRemoteJWKSet(new URL('/auth/keys', issuer), { timeoutDuration: 5000 });

// Exchange only a fresh code. Never persist an Apple token, even across deletion retries.
export async function prepareAppleRevocation(
  subject: string | undefined, code: unknown, config: ReturnType<typeof appleSignInConfig>,
  post: typeof fetch = fetch, keys: import('npm:jose@6.2.19').JWTVerifyGetKey = appleKeys,
) {
  if (!subject) return { status: 'unlinked' } as const;
  const manual = { status: 'manual' } as const;
  if (!config || typeof code !== 'string' || !code || code.length > 2048) return manual;
  try {
    const { clientId, teamId, keyId, privateKey } = config;
    const key = await importPKCS8(atob(privateKey), 'ES256');
    const secret = await new SignJWT({}).setProtectedHeader({ alg: 'ES256', kid: keyId })
      .setIssuer(teamId).setSubject(clientId).setAudience(issuer)
      .setIssuedAt().setExpirationTime('5m').sign(key);
    const send = (path: string, fields: Record<string, string>) => post(issuer + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ client_id: clientId, client_secret: secret, ...fields }),
    });
    const response = await send('/auth/token', { code, grant_type: 'authorization_code' });
    if (!response.ok) return manual;
    const tokens = await response.json();
    const { payload } = await jwtVerify(tokens.id_token, keys, {
      issuer, audience: clientId, algorithms: ['RS256'], requiredClaims: ['exp', 'sub'],
    });
    if (payload.sub !== subject) return { status: 'mismatch' } as const;
    const hint = tokens.refresh_token ? 'refresh_token' : 'access_token';
    const token = tokens[hint];
    if (!token || typeof token !== 'string') return manual;
    // Only revoke after the server confirms deletion can proceed.
    return {
      status: 'ready',
      async revoke() {
        try {
          const result = await send('/auth/revoke', { token, token_type_hint: hint });
          return result.status === 200 ? 'revoked' : 'manual';
        } catch {
          return 'manual';
        }
      },
    } as const;
  } catch {
    // A provider outage cannot prevent the user from deleting their SayMyDay account.
    return manual;
  }
}
