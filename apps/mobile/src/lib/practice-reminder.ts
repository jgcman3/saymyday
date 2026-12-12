import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import type { DevicePushToken } from 'expo-notifications';
import type { SourceLanguage } from '../../../../packages/contracts';
import { isExpoGo, supabase } from './supabase';
import { translate } from './translation';

const legacyReminderId = 'saymyday.practice-reminder';
const channelId = 'saymyday.study-reminders';
const preferenceKey = (userId: string) => `${channelId}.${userId}`;
const tokenKey = (userId: string) => `${channelId}.token.${userId}`;
const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
const nativeApp = !isExpoGo && (Platform.OS === 'ios' || Platform.OS === 'android');
export const practiceRemindersSupported = nativeApp && Boolean(projectId)
  && (Platform.OS === 'ios' || Constants.expoConfig?.extra?.androidPushConfigured === true);

async function prepareNotifications(language: SourceLanguage) {
  const notifications = await import('expo-notifications');
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(channelId, {
      name: translate(language, '연습 알림'), importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  return notifications;
}

export async function practiceReminderOptedIn(userId: string) {
  return practiceRemindersSupported && await SecureStore.getItemAsync(preferenceKey(userId)) === '1';
}

export async function requestPracticeReminders(userId: string, language: SourceLanguage, openSettings = false): Promise<boolean> {
  if (!practiceRemindersSupported) return false;
  const notifications = await prepareNotifications(language);
  let permission = await notifications.getPermissionsAsync();
  if (!permission.granted && permission.ios?.status !== notifications.IosAuthorizationStatus.PROVISIONAL && !permission.canAskAgain && openSettings) {
    await SecureStore.setItemAsync(preferenceKey(userId), '1');
    await Linking.openSettings();
    return false;
  }
  if (!permission.granted && permission.canAskAgain) permission = await notifications.requestPermissionsAsync();
  if (!permission.granted && permission.ios?.status !== notifications.IosAuthorizationStatus.PROVISIONAL) return false;
  await SecureStore.setItemAsync(preferenceKey(userId), '1');
  return true;
}

export async function syncPracticeReminders(userId: string, language: SourceLanguage, devicePushToken?: DevicePushToken) {
  if (!await practiceReminderOptedIn(userId)) return;
  const notifications = await prepareNotifications(language);
  const permission = await notifications.getPermissionsAsync();
  const previous = await SecureStore.getItemAsync(tokenKey(userId));
  if (!permission.granted && permission.ios?.status !== notifications.IosAuthorizationStatus.PROVISIONAL) {
    if (previous) {
      const { error } = await supabase.rpc('unregister_study_reminder_device', { p_token: previous });
      if (error) throw error;
      await SecureStore.deleteItemAsync(tokenKey(userId));
    }
    return;
  }
  const token = (await notifications.getExpoPushTokenAsync({ projectId, devicePushToken })).data;
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user.id !== userId) return;
  const { error } = await supabase.rpc('register_study_reminder_device', { p_token: token, p_previous_token: previous });
  if (error) throw error;
  if (token !== previous) await SecureStore.setItemAsync(tokenKey(userId), token);
}

export async function clearLegacyPracticeReminder() {
  if (!nativeApp) return;
  const notifications = await import('expo-notifications');
  await notifications.cancelScheduledNotificationAsync(legacyReminderId);
}

export async function clearPracticeReminder(userId?: string) {
  if (!nativeApp) return;
  await clearLegacyPracticeReminder();
  if (userId) await Promise.all([
    SecureStore.deleteItemAsync(preferenceKey(userId)), SecureStore.deleteItemAsync(tokenKey(userId)),
    SecureStore.deleteItemAsync(`${legacyReminderId}.${userId}`),
  ]);
}
