import { exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from 'npm:jose@6.2.19';
import { prepareAppleRevocation } from './apple-revocation.ts';
import { strict as assert } from 'node:assert';

const issuer = 'https://appleid.apple.com';
const signing = await generateKeyPair('ES256', { extractable: true });
const apple = await generateKeyPair('RS256');
const config = { teamId: 'team', keyId: 'key', clientId: 'app', privateKey: btoa(await exportPKCS8(signing.privateKey)) };
const keys = async () => apple.publicKey;
async function identity(sub = 'me', audience = 'app') {
  return await new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setIssuer(issuer)
    .setSubject(sub).setAudience(audience).setExpirationTime('2m').sign(apple.privateKey);
}

for (const hint of ['refresh_token', 'access_token']) {
  Deno.test('Apple deletion verifies the client and defers revoking ' + hint, async () => {
    const calls: string[] = [];
    const post: typeof fetch = async (url, init) => {
      calls.push(String(url));
      const form = init?.body as URLSearchParams;
      const { payload } = await jwtVerify(form.get('client_secret')!, signing.publicKey, { issuer: 'team', audience: issuer });
      assert.equal(payload.sub, 'app');
      assert.equal(form.get('client_id'), 'app');
      if (calls.length === 1) {
        assert.equal(form.get('code'), 'fresh');
        return Response.json({ id_token: await identity(), access_token: 'access', [hint]: 'chosen' });
      }
      assert.equal(form.get('token_type_hint'), hint);
      assert.equal(form.get('token'), 'chosen');
      return new Response(null, { status: 200 });
    };
    const plan = await prepareAppleRevocation('me', 'fresh', config, post, keys);
    assert.equal(plan.status, 'ready');
    assert.deepEqual(calls, [issuer + '/auth/token']);
    assert.equal(await plan.revoke(), 'revoked');
    assert.equal(calls[1], issuer + '/auth/revoke');
  });
}

Deno.test('Apple deletion rejects a different account and never revokes an unverified token', async () => {
  for (const [sub, aud, result] of [['other', 'app', 'mismatch'], ['me', 'other-app', 'manual']]) {
    const post = async () => Response.json({ id_token: await identity(sub, aud), refresh_token: 'unused' });
    assert.equal((await prepareAppleRevocation('me', 'code', config, post, keys)).status, result);
  }
});

Deno.test('unlinked accounts skip Apple and unavailable credentials allow manual disconnection', async () => {
  let calls = 0;
  const offline = async () => { calls++; throw new Error('offline'); };
  assert.equal((await prepareAppleRevocation(undefined, 'code', config, offline)).status, 'unlinked');
  assert.equal((await prepareAppleRevocation('me', null, config, offline)).status, 'manual');
  assert.equal((await prepareAppleRevocation('me', 'code', null, offline)).status, 'manual');
  assert.equal(calls, 0);
  assert.equal((await prepareAppleRevocation('me', 'code', config, offline)).status, 'manual');
  assert.equal(calls, 1);
});
