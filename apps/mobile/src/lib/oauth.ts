import { supabase } from './supabase';
let pending: { code: string; promise: Promise<void> } | undefined;
/** Native deep links and openAuthSession can deliver the same one-use code. */
export function completeOAuth(code: string): Promise<void> {
  if (pending?.code === code) return pending.promise;
  const promise = supabase.auth.exchangeCodeForSession(code).then(({ error }) => { if (error) throw error; });
  pending = { code, promise };
  return promise;
}
