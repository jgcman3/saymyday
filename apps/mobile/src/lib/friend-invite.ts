import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const pendingKey = 'saymyday.pending-friend-invite';
let pendingInMemory: string | null = null;

export function friendInviteCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let code = value.trim();
  if (code.includes('://')) {
    try { code = new URL(code).searchParams.get('invite') ?? ''; }
    catch { return null; }
  }
  const compact = code.replace(/-/g, '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(compact)) return null;
  return [
    compact.slice(0, 8), compact.slice(8, 12), compact.slice(12, 16),
    compact.slice(16, 20), compact.slice(20),
  ].join('-');
}

export async function rememberFriendInvite(code: string) {
  pendingInMemory = code;
  try {
    if (Platform.OS === 'web') sessionStorage.setItem(pendingKey, code);
    else await SecureStore.setItemAsync(pendingKey, code);
  } catch { /* Keep the invite available during this app session. */ }
}

export async function pendingFriendInvite() {
  if (pendingInMemory) return pendingInMemory;
  try {
    const saved = Platform.OS === 'web' ? sessionStorage.getItem(pendingKey) : await SecureStore.getItemAsync(pendingKey);
    return friendInviteCode(saved);
  } catch { return null; }
}

export async function clearFriendInvite(code: string) {
  if (await pendingFriendInvite() !== code) return;
  pendingInMemory = null;
  try {
    if (Platform.OS === 'web') sessionStorage.removeItem(pendingKey);
    else await SecureStore.deleteItemAsync(pendingKey);
  } catch { /* The current screen still retains the invitation. */ }
}
