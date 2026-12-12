import 'react-native-url-polyfill/auto';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { fetch as fetchExpo } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { createClient, processLock } from '@supabase/supabase-js';
import { expoGoLocalUrl } from './expo-go-local-url';
import { createSecureStorage } from './secure-storage';

const extra = Constants.expoConfig?.extra ?? {};
export const isExpoGo = Platform.OS !== 'web' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const apiUrl = extra.supabaseUrl ?? 'http://127.0.0.1:56321';
const supabaseUrl = isExpoGo && extra.environment === 'local'
  ? expoGoLocalUrl(apiUrl, Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost)
  : apiUrl;
export const configured = Boolean(extra.supabaseUrl && extra.supabaseKey);
const nativeStorage = createSecureStorage({ getItem: SecureStore.getItemAsync, setItem: SecureStore.setItemAsync, removeItem: SecureStore.deleteItemAsync });
const webStorage = {
  getItem: async (key: string) => typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key),
  setItem: async (key: string, value: string) => { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, value); },
  removeItem: async (key: string) => { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key); },
};
export const supabase = createClient(supabaseUrl, extra.supabaseKey || 'not-configured', {
  auth: { storage: Platform.OS === 'web' ? webStorage : nativeStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce', lock: processLock },
  global: {
    fetch: (input, init) => Platform.OS !== 'web' && init?.body instanceof FormData
      ? fetchExpo(input, init) : fetch(input, init),
  },
});
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh());
}

export function cardAudioUrl(signedUrl: string) {
  const { pathname, search } = new URL(signedUrl, supabaseUrl);
  if (!pathname.startsWith('/storage/v1/object/sign/card-audio/')) throw new Error('invalid_audio');
  // The local Edge Function can sign with an origin reachable only inside Supabase.
  return new URL(pathname + search, supabaseUrl).toString();
}

export async function exposeCardAnswer(cardId: string) {
  const result = await supabase.rpc('expose_answer', { p_card: cardId });
  if (result.error) throw result.error;
}

export async function api<T>(body: Record<string, unknown> | FormData): Promise<T> {
  const { data, error } = await supabase.functions.invoke('api', { body });
  if (error) {
    const response = 'context' in error ? error.context : null;
    let code = 'request_failed';
    if (typeof response?.json === 'function') {
      const payload = await response.json().catch(() => null);
      if (typeof payload?.error === 'string') code = payload.error;
    }
    throw new Error(code);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
