import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router, useRootNavigationState } from 'expo-router';
import type { NotificationResponse } from 'expo-notifications';
import { streakProgress } from '../../../../packages/domain/progress';
import { clearLegacyPracticeReminder, practiceRemindersSupported, syncPracticeReminders } from '../lib/practice-reminder';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { studyWidgetAvailable, updateStudyWidget } from '../lib/study-widget';

export function DeviceLearningTools() {
  const { catalog, daily, profile, ready, session, today } = useApp();
  const { language } = useAppLanguage();
  const navigation = useRootNavigationState();
  const userId = profile?.id === session?.user.id ? profile?.id : undefined;
  const canOpenReminder = !!profile && !!userId && profile.starter_step == null && !profile.onboarding_welcome_pending && !profile.account_deletion_requested_at;

  useEffect(() => {
    void clearLegacyPracticeReminder().catch(() => {});
  }, []);

  useEffect(() => {
    if (!ready || !userId || !practiceRemindersSupported) return;
    const sync = () => { void syncPracticeReminders(userId, language).catch(() => {}); };
    sync();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') sync(); });
    let cancelled = false;
    let removeTokenListener: (() => void) | undefined;
    void import('expo-notifications').then(notifications => {
      if (cancelled) return;
      const listener = notifications.addPushTokenListener(token => { void syncPracticeReminders(userId, language, token).catch(() => {}); });
      removeTokenListener = () => listener.remove();
    }).catch(() => {});
    return () => { cancelled = true; subscription.remove(); removeTokenListener?.(); };
  }, [language, ready, userId]);

  useEffect(() => {
    if (!ready || !navigation?.key || !canOpenReminder || !practiceRemindersSupported) return;
    let cancelled = false;
    let removeResponseListener: (() => void) | undefined;
    void import('expo-notifications').then(notifications => {
      if (cancelled) return;
      function openReminder(response: NotificationResponse) {
        const action = response.notification.request.content.data?.studyReminder;
        if (action !== 'review' && action !== 'register') return;
        notifications.clearLastNotificationResponse();
        router.navigate(action === 'review' ? '/home' : '/create');
      }
      const listener = notifications.addNotificationResponseReceivedListener(openReminder);
      removeResponseListener = () => listener.remove();
      const response = notifications.getLastNotificationResponse();
      if (response) openReminder(response);
    }).catch(() => {});
    return () => { cancelled = true; removeResponseListener?.(); };
  }, [canOpenReminder, navigation?.key, ready, userId]);

  useEffect(() => {
    if (!ready || !studyWidgetAvailable) return;
    const days = canOpenReminder ? streakProgress(daily.map(day => day.day), today).current : 0;
    const review = canOpenReminder ? { today, timezone: profile.timezone, sentences: catalog.groups.all
      .filter(item => item.scheduled || item.group === '1-day').map(item => item.card.source) } : undefined;
    void updateStudyWidget(days, language, review).catch(() => {});
  }, [canOpenReminder, catalog, daily, language, profile, ready, today]);
  return null;
}
