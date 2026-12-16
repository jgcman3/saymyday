import { AppleAuthenticationScope, signInAsync } from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { supabase } from './supabase';

// Get a one-time code without changing the signed-in Supabase session.
export async function appleDeletionCode() {
  try {
    return (await signInAsync({})).authorizationCode;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return undefined;
    return null;
  }
}

export async function signInWithApple() {
  // Apple signs the hash. Supabase verifies it against this request's original nonce.
  const nonce = randomUUID();
  const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce);
  let credential;
  try {
    credential = await signInAsync({
      requestedScopes: [AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return;
    throw error;
  }

  if (!credential.identityToken) throw new Error('missing_apple_identity_token');
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple', token: credential.identityToken, nonce,
  });
  if (error) throw error;
}
