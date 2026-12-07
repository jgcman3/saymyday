import 'react-native-url-polyfill/auto';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { createClient, processLock } from '@supabase/supabase-js';
import { createSecureStorage } from './secure-storage';

const extra = Constants.expoConfig?.extra ?? {};
export const configured = Boolean(extra.supabaseUrl && extra.supabaseKey);
const nativeStorage = createSecureStorage({ getItem: SecureStore.getItemAsync, setItem: SecureStore.setItemAsync, removeItem: SecureStore.deleteItemAsync });
const webStorage = {
  getItem: async (key: string) => typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key),
  setItem: async (key: string, value: string) => { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, value); },
  removeItem: async (key: string) => { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key); },
};
export const supabase = createClient(extra.supabaseUrl ?? 'http://127.0.0.1:56321', extra.supabaseKey || 'not-configured', {
  auth: { storage: Platform.OS === 'web' ? webStorage : nativeStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce', lock: processLock },
});
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', state => state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh());
}
export async function api<T>(body: Record<string, unknown> | FormData): Promise<T> {
  const { data, error } = await supabase.functions.invoke('api', { body });
  if (error) {
    const response = 'context' in error ? error.context : null;
    let code = 'request_failed';
    if (response instanceof Response) {
      const payload = await response.json().catch(() => null);
      if (typeof payload?.error === 'string') code = payload.error;
    }
    throw new Error(code);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
